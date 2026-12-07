-- ==============================================================================
-- MIGRATION 002: FUNGSI ATOMIK POSTGRESQL RPC & RATE LIMITER
-- Seluruh mutasi kritis dikunci pada satu transaksi DB untuk mencegah race condition.
-- ==============================================================================

-- 1. PENDAFTARAN PESERTA ATOMIK DENGAN PENGUNCIAN KUOTA (FOR UPDATE)
CREATE OR REPLACE FUNCTION public.rpc_register_participant(
    p_event_id uuid,
    p_nim text,
    p_full_name text,
    p_email text,
    p_phone_wa text,
    p_class_label text,
    p_study_program_id uuid,
    p_reg_source text,
    p_ticket_token_hash text,
    p_ticket_public_code text,
    p_bound_device_hash text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_event public.events%ROWTYPE;
    v_participant_id uuid;
    v_existing_reg public.event_registrations%ROWTYPE;
    v_new_reg public.event_registrations%ROWTYPE;
BEGIN
    IF p_nim IS NULL OR length(trim(p_nim)) = 0 THEN
        RETURN jsonb_build_object('ok', false, 'code', 'INVALID_NIM', 'message', 'NIM peserta wajib diisi.');
    END IF;

    IF p_reg_source NOT IN ('SELF_REG', 'BULK_IMPORT', 'OTS_WALKIN', 'CLASS_CODE') THEN
        RETURN jsonb_build_object('ok', false, 'code', 'INVALID_SOURCE', 'message', 'Sumber registrasi tidak valid.');
    END IF;

    -- Kunci baris acara untuk mencegah overbooking saat pendaftaran paralel
    SELECT * INTO v_event
    FROM public.events
    WHERE id = p_event_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'code', 'EVENT_NOT_FOUND', 'message', 'Kegiatan tidak ditemukan.');
    END IF;

    IF p_reg_source IN ('SELF_REG', 'CLASS_CODE') AND NOT v_event.is_registration_open THEN
        RETURN jsonb_build_object('ok', false, 'code', 'REGISTRATION_CLOSED', 'message', 'Pendaftaran untuk kegiatan ini sedang ditutup oleh panitia.');
    END IF;

    -- Upsert data master peserta berdasarkan NIM
    INSERT INTO public.participants (nim, full_name, email, phone_wa, study_program_id, class_label)
    VALUES (
        trim(p_nim),
        trim(p_full_name),
        lower(trim(p_email)),
        NULLIF(trim(COALESCE(p_phone_wa, '')), ''),
        p_study_program_id,
        NULLIF(trim(COALESCE(p_class_label, '')), '')
    )
    ON CONFLICT (nim) DO UPDATE SET
        full_name = EXCLUDED.full_name,
        email = EXCLUDED.email,
        phone_wa = COALESCE(EXCLUDED.phone_wa, public.participants.phone_wa),
        study_program_id = COALESCE(EXCLUDED.study_program_id, public.participants.study_program_id),
        class_label = COALESCE(EXCLUDED.class_label, public.participants.class_label),
        updated_at = now()
    RETURNING id INTO v_participant_id;

    -- Idempotensi: jika NIM sudah terdaftar di acara ini, kembalikan registrasi yang sudah ada
    SELECT * INTO v_existing_reg
    FROM public.event_registrations
    WHERE event_id = p_event_id AND participant_id = v_participant_id;

    IF FOUND THEN
        IF v_existing_reg.registration_status = 'CANCELLED' THEN
            IF v_event.registered_count >= v_event.quota THEN
                RETURN jsonb_build_object('ok', false, 'code', 'QUOTA_FULL', 'message', format('Mohon maaf, kuota kegiatan (%s kursi) telah penuh.', v_event.quota));
            END IF;

            UPDATE public.event_registrations
            SET registration_status = 'CONFIRMED',
                reg_source = p_reg_source
            WHERE id = v_existing_reg.id
            RETURNING * INTO v_existing_reg;

            UPDATE public.events
            SET registered_count = registered_count + 1
            WHERE id = p_event_id;
        END IF;

        RETURN jsonb_build_object(
            'ok', true,
            'already_registered', true,
            'registration_id', v_existing_reg.id,
            'participant_id', v_participant_id,
            'ticket_public_code', v_existing_reg.ticket_public_code,
            'registration_status', v_existing_reg.registration_status,
            'check_in_at', v_existing_reg.check_in_at,
            'check_out_at', v_existing_reg.check_out_at
        );
    END IF;

    -- Cek kuota ketat sebelum insert baru
    IF v_event.registered_count >= v_event.quota THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'QUOTA_FULL',
            'message', format('Mohon maaf, kuota kegiatan (%s kursi) telah penuh.', v_event.quota)
        );
    END IF;

    INSERT INTO public.event_registrations (
        event_id,
        participant_id,
        reg_source,
        registration_status,
        ticket_token_hash,
        ticket_public_code,
        bound_device_hash
    )
    VALUES (
        p_event_id,
        v_participant_id,
        p_reg_source,
        'CONFIRMED',
        p_ticket_token_hash,
        p_ticket_public_code,
        p_bound_device_hash
    )
    RETURNING * INTO v_new_reg;

    UPDATE public.events
    SET registered_count = registered_count + 1
    WHERE id = p_event_id;

    RETURN jsonb_build_object(
        'ok', true,
        'already_registered', false,
        'registration_id', v_new_reg.id,
        'participant_id', v_participant_id,
        'ticket_public_code', v_new_reg.ticket_public_code,
        'registration_status', v_new_reg.registration_status,
        'check_in_at', v_new_reg.check_in_at,
        'check_out_at', v_new_reg.check_out_at
    );
END;
$$;

-- 2. PENCATATAN PRESENSI 2-TAHAP ATOMIK + AUDIT LOG
CREATE OR REPLACE FUNCTION public.rpc_record_attendance(
    p_registration_id uuid,
    p_phase text,
    p_method text,
    p_actor_user_id uuid DEFAULT NULL,
    p_device_hash text DEFAULT NULL,
    p_ip_hash text DEFAULT NULL,
    p_user_agent text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_reg public.event_registrations%ROWTYPE;
    v_event public.events%ROWTYPE;
    v_now timestamptz := now();
BEGIN
    IF p_phase NOT IN ('IN', 'OUT') THEN
        RETURN jsonb_build_object('ok', false, 'code', 'INVALID_PHASE', 'message', 'Tahap presensi harus IN atau OUT.');
    END IF;

    IF p_method NOT IN ('SCANNER', 'DYNAMIC_QR', 'DYNAMIC_PIN', 'OTS_MANUAL') THEN
        RETURN jsonb_build_object('ok', false, 'code', 'INVALID_METHOD', 'message', 'Metode presensi tidak valid.');
    END IF;

    SELECT * INTO v_reg
    FROM public.event_registrations
    WHERE id = p_registration_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'code', 'REGISTRATION_NOT_FOUND', 'message', 'Data tiket peserta tidak ditemukan.');
    END IF;

    IF v_reg.registration_status <> 'CONFIRMED' THEN
        RETURN jsonb_build_object('ok', false, 'code', 'NOT_CONFIRMED', 'message', 'Status pendaftaran tiket tidak aktif.');
    END IF;

    SELECT * INTO v_event
    FROM public.events
    WHERE id = v_reg.event_id;

    IF p_phase = 'IN' AND NOT v_event.is_checkin_open THEN
        RETURN jsonb_build_object('ok', false, 'code', 'GATE_CLOSED', 'message', 'Gerbang Check-In masih dikunci oleh panitia.');
    END IF;

    IF p_phase = 'OUT' AND NOT v_event.is_checkout_open THEN
        RETURN jsonb_build_object('ok', false, 'code', 'GATE_CLOSED', 'message', 'Gerbang Check-Out masih dikunci oleh panitia.');
    END IF;

    -- Validasi pengikatan perangkat bila presensi mandiri (DYNAMIC_QR / DYNAMIC_PIN)
    IF p_method IN ('DYNAMIC_QR', 'DYNAMIC_PIN') AND p_device_hash IS NOT NULL THEN
        IF v_reg.bound_device_hash IS NOT NULL AND v_reg.bound_device_hash <> p_device_hash THEN
            RETURN jsonb_build_object(
                'ok', false,
                'code', 'DEVICE_MISMATCH',
                'message', 'Tiket ini sudah terikat pada perangkat lain. Hubungi meja bantuan panitia jika perlu reset perangkat.'
            );
        END IF;
    END IF;

    IF p_phase = 'IN' THEN
        IF v_reg.check_in_at IS NOT NULL THEN
            RETURN jsonb_build_object(
                'ok', false,
                'code', 'ALREADY_CHECKED_IN',
                'message', 'Peserta sudah tercatat Check-In sebelumnya.',
                'check_in_at', v_reg.check_in_at
            );
        END IF;

        UPDATE public.event_registrations
        SET check_in_at = v_now,
            check_in_method = p_method,
            checked_in_by_user_id = p_actor_user_id,
            bound_device_hash = COALESCE(bound_device_hash, p_device_hash)
        WHERE id = v_reg.id
        RETURNING * INTO v_reg;
    ELSE
        IF v_reg.check_in_at IS NULL THEN
            RETURN jsonb_build_object(
                'ok', false,
                'code', 'CHECKIN_REQUIRED',
                'message', 'Peserta belum tercatat Check-In awal. Selesaikan Check-In terlebih dahulu.'
            );
        END IF;

        IF v_reg.check_out_at IS NOT NULL THEN
            RETURN jsonb_build_object(
                'ok', false,
                'code', 'ALREADY_CHECKED_OUT',
                'message', 'Peserta sudah tercatat Check-Out sebelumnya.',
                'check_out_at', v_reg.check_out_at
            );
        END IF;

        UPDATE public.event_registrations
        SET check_out_at = v_now,
            check_out_method = p_method,
            checked_out_by_user_id = p_actor_user_id
        WHERE id = v_reg.id
        RETURNING * INTO v_reg;
    END IF;

    INSERT INTO public.attendance_logs (
        registration_id,
        event_id,
        phase,
        method,
        actor_user_id,
        ip_hash,
        user_agent,
        scanned_at
    )
    VALUES (
        v_reg.id,
        v_reg.event_id,
        p_phase,
        p_method,
        p_actor_user_id,
        p_ip_hash,
        left(COALESCE(p_user_agent, ''), 240),
        v_now
    );

    RETURN jsonb_build_object(
        'ok', true,
        'registration_id', v_reg.id,
        'phase', p_phase,
        'timestamp', v_now,
        'check_in_at', v_reg.check_in_at,
        'check_out_at', v_reg.check_out_at
    );
END;
$$;

-- 3. EVALUASI & PENERBITAN SERTIFIKAT ATOMIK (ANTI NOMOR SERI KEMBAR)
CREATE OR REPLACE FUNCTION public.rpc_submit_feedback_and_issue_certificate(
    p_registration_id uuid,
    p_rating_speaker smallint,
    p_rating_material smallint,
    p_rating_venue smallint,
    p_comment text,
    p_verification_code text,
    p_skp_points numeric DEFAULT 2.00
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_reg public.event_registrations%ROWTYPE;
    v_event public.events%ROWTYPE;
    v_existing_cert public.certificates%ROWTYPE;
    v_signer public.app_users%ROWTYPE;
    v_next_seq integer;
    v_cert_number text;
    v_new_cert public.certificates%ROWTYPE;
BEGIN
    IF p_comment IS NULL OR length(trim(p_comment)) < 5 THEN
        RETURN jsonb_build_object('ok', false, 'code', 'COMMENT_TOO_SHORT', 'message', 'Masukan dan intisari pembelajaran minimal 5 karakter.');
    END IF;

    SELECT * INTO v_reg
    FROM public.event_registrations
    WHERE id = p_registration_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'code', 'REGISTRATION_NOT_FOUND', 'message', 'Data pendaftaran peserta tidak ditemukan.');
    END IF;

    IF v_reg.check_in_at IS NULL OR v_reg.check_out_at IS NULL THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'ATTENDANCE_INCOMPLETE',
            'message', 'Peserta wajib menyelesaikan Check-In dan Check-Out sebelum mengklaim E-Sertifikat.'
        );
    END IF;

    -- Idempotensi bila sertifikat sudah terbit
    SELECT * INTO v_existing_cert
    FROM public.certificates
    WHERE registration_id = p_registration_id;

    IF FOUND THEN
        RETURN jsonb_build_object(
            'ok', true,
            'already_issued', true,
            'certificate_id', v_existing_cert.id,
            'certificate_number', v_existing_cert.certificate_number,
            'verification_code', v_existing_cert.verification_code,
            'issued_at', v_existing_cert.issued_at
        );
    END IF;

    -- Kunci baris acara untuk menaikkan cert_seq_counter secara atomik
    SELECT * INTO v_event
    FROM public.events
    WHERE id = v_reg.event_id
    FOR UPDATE;

    -- Tentukan pejabat penandatangan resmi dari database (tanpa hardcode)
    IF v_event.signer_user_id IS NOT NULL THEN
        SELECT * INTO v_signer
        FROM public.app_users
        WHERE id = v_event.signer_user_id
          AND approval_status = 'APPROVED'
          AND is_active = true;
    END IF;

    IF v_signer.id IS NULL THEN
        SELECT * INTO v_signer
        FROM public.app_users
        WHERE can_sign_certificate = true
          AND approval_status = 'APPROVED'
          AND is_active = true
        ORDER BY CASE role WHEN 'ADMIN' THEN 1 WHEN 'SUPER_ADMIN' THEN 2 ELSE 3 END, created_at ASC
        LIMIT 1;
    END IF;

    IF v_signer.id IS NULL THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'SIGNER_NOT_CONFIGURED',
            'message', 'Penandatangan resmi sertifikat belum ditetapkan oleh Super Admin.'
        );
    END IF;

    INSERT INTO public.event_feedbacks (
        registration_id,
        rating_speaker,
        rating_material,
        rating_venue,
        comment
    )
    VALUES (
        p_registration_id,
        p_rating_speaker,
        p_rating_material,
        p_rating_venue,
        trim(p_comment)
    )
    ON CONFLICT (registration_id) DO UPDATE SET
        rating_speaker = EXCLUDED.rating_speaker,
        rating_material = EXCLUDED.rating_material,
        rating_venue = EXCLUDED.rating_venue,
        comment = EXCLUDED.comment,
        submitted_at = now();

    UPDATE public.events
    SET cert_seq_counter = cert_seq_counter + 1
    WHERE id = v_event.id
    RETURNING cert_seq_counter INTO v_next_seq;

    v_cert_number := format('%s/%s', v_event.cert_number_prefix, lpad(v_next_seq::text, 3, '0'));

    INSERT INTO public.certificates (
        registration_id,
        event_id,
        serial_sequence,
        certificate_number,
        verification_code,
        signer_name_snapshot,
        signer_nip_snapshot,
        signer_title_snapshot,
        skp_points
    )
    VALUES (
        p_registration_id,
        v_event.id,
        v_next_seq,
        v_cert_number,
        upper(trim(p_verification_code)),
        v_signer.full_name,
        v_signer.nip_or_nim,
        COALESCE(NULLIF(trim(v_signer.title), ''), 'Kepala Biro Kewirausahaan UMB'),
        p_skp_points
    )
    RETURNING * INTO v_new_cert;

    RETURN jsonb_build_object(
        'ok', true,
        'already_issued', false,
        'certificate_id', v_new_cert.id,
        'certificate_number', v_new_cert.certificate_number,
        'verification_code', v_new_cert.verification_code,
        'signer_name_snapshot', v_new_cert.signer_name_snapshot,
        'signer_nip_snapshot', v_new_cert.signer_nip_snapshot,
        'signer_title_snapshot', v_new_cert.signer_title_snapshot,
        'issued_at', v_new_cert.issued_at
    );
END;
$$;

-- 4. RATE LIMITER ATOMIK SERVERLESS-SAFE
CREATE OR REPLACE FUNCTION public.rpc_check_rate_limit(
    p_bucket_key text,
    p_max_attempts integer,
    p_window_seconds integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_row public.rate_limit_buckets%ROWTYPE;
    v_now timestamptz := now();
    v_window interval := make_interval(secs => GREATEST(1, p_window_seconds));
    v_elapsed integer;
BEGIN
    SELECT * INTO v_row
    FROM public.rate_limit_buckets
    WHERE bucket_key = p_bucket_key
    FOR UPDATE;

    IF NOT FOUND OR (v_now - v_row.window_started_at) >= v_window THEN
        INSERT INTO public.rate_limit_buckets (bucket_key, hit_count, window_started_at)
        VALUES (p_bucket_key, 1, v_now)
        ON CONFLICT (bucket_key) DO UPDATE SET
            hit_count = 1,
            window_started_at = v_now;

        RETURN jsonb_build_object(
            'allowed', true,
            'remaining', GREATEST(0, p_max_attempts - 1),
            'retry_after_seconds', 0
        );
    END IF;

    IF v_row.hit_count >= p_max_attempts THEN
        v_elapsed := GREATEST(0, floor(extract(epoch FROM (v_now - v_row.window_started_at)))::integer);
        RETURN jsonb_build_object(
            'allowed', false,
            'remaining', 0,
            'retry_after_seconds', GREATEST(1, p_window_seconds - v_elapsed)
        );
    END IF;

    UPDATE public.rate_limit_buckets
    SET hit_count = hit_count + 1
    WHERE bucket_key = p_bucket_key;

    RETURN jsonb_build_object(
        'allowed', true,
        'remaining', GREATEST(0, p_max_attempts - (v_row.hit_count + 1)),
        'retry_after_seconds', 0
    );
END;
$$;

-- PEMBATASAN EKSEKUSI RPC HANYA UNTUK SERVICE_ROLE
REVOKE ALL ON FUNCTION public.rpc_register_participant(uuid, text, text, text, text, text, uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rpc_record_attendance(uuid, text, text, uuid, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rpc_submit_feedback_and_issue_certificate(uuid, smallint, smallint, smallint, text, text, numeric) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rpc_check_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.rpc_register_participant(uuid, text, text, text, text, text, uuid, text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.rpc_record_attendance(uuid, text, text, uuid, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.rpc_submit_feedback_and_issue_certificate(uuid, smallint, smallint, smallint, text, text, numeric) TO service_role;
GRANT EXECUTE ON FUNCTION public.rpc_check_rate_limit(text, integer, integer) TO service_role;

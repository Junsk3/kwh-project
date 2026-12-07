import { NextResponse } from "next/server";
import QRCode from "qrcode";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const token = (searchParams.get("token") || "").trim();

    if (!token || token.length > 300) {
      return new NextResponse("Parameter token wajib diisi (maksimal 300 karakter)", {
        status: 400,
      });
    }

    const qrBuffer = await QRCode.toBuffer(token, {
      errorCorrectionLevel: "H",
      margin: 2,
      width: 320,
      color: {
        dark: "#003366",
        light: "#FFFFFF",
      },
    });

    return new NextResponse(new Uint8Array(qrBuffer), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new NextResponse("Failed to generate QR code", { status: 500 });
  }
}

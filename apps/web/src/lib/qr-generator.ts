import QRCode from "qrcode";

export async function generateQrPng(text: string): Promise<Buffer> {
  return QRCode.toBuffer(text, {
    width: 200,
    margin: 2,
    errorCorrectionLevel: "H",
  });
}

export async function generateQrSvg(text: string): Promise<string> {
  return QRCode.toString(text, {
    type: "svg",
    width: 200,
    margin: 2,
    errorCorrectionLevel: "H",
  });
}

// goQR is called by the backend; the browser never calls the third-party service directly.
export async function getQrImage(text) {
  const url = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(text)}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error(`QR service returned ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

import { useRef } from "react";
import { Download, Printer } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

type RoomQrCodeProps = {
  token: string;
  roomName: string;
  roomFloor?: string;
};

function sanitizeFileName(value: string): string {
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || "room";
}

export function RoomQrCode({ token, roomName, roomFloor }: RoomQrCodeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) {
      toast.error("QR code is not ready yet. Please try again.");
      return;
    }

    try {
      const dataUrl = canvas.toDataURL("image/png");
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = `${sanitizeFileName(roomName)}-qr.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success("QR code downloaded");
    } catch {
      toast.error("Unable to download the QR code.");
    }
  };

  const handlePrint = () => {
    const canvas = canvasRef.current;
    if (!canvas) {
      toast.error("QR code is not ready yet. Please try again.");
      return;
    }

    const printWindow = window.open(
      "",
      "_blank",
      "width=720,height=820,resizable=yes,scrollbars=yes",
    );
    if (!printWindow) {
      toast.error(
        "Unable to open the print window. Allow pop-ups for this site and try again.",
      );
      return;
    }

    try {
      printWindow.opener = null;
      const dataUrl = canvas.toDataURL("image/png");
      const doc = printWindow.document;
      doc.title = `QR code · ${roomName}`;
      doc.body.innerHTML = "";
      doc.body.style.cssText =
        "margin:0;padding:32px;background:#ffffff;color:#0b1220;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;";

      const wrapper = doc.createElement("div");
      wrapper.style.cssText =
        "max-width:560px;margin:0 auto;display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;";

      const title = doc.createElement("h1");
      title.textContent = roomName;
      title.style.cssText = "margin:0;font-size:24px;line-height:1.25;";

      const subtitle = doc.createElement("p");
      subtitle.textContent = roomFloor
        ? `Room QR code · ${roomFloor}`
        : "Room QR code";
      subtitle.style.cssText = "margin:0;font-size:14px;color:#475569;";

      const image = doc.createElement("img");
      image.alt = `QR code for ${roomName}`;
      image.style.cssText =
        "display:block;width:360px;max-width:100%;height:auto;margin:16px 0;";
      image.onload = () => {
        printWindow.focus();
        printWindow.print();
      };
      image.src = dataUrl;

      const hint = doc.createElement("p");
      hint.textContent =
        "Scan this code with the cleaning app to verify a cleaning scan for this room.";
      hint.style.cssText = "margin:0;font-size:13px;color:#475569;";

      wrapper.append(title, subtitle, image, hint);
      doc.body.appendChild(wrapper);
      doc.close();
    } catch {
      printWindow.close();
      toast.error("Unable to prepare the QR code for printing.");
    }
  };

  return (
    <div className="flex flex-col gap-4 rounded-xl border bg-muted/30 p-4 sm:flex-row sm:items-start">
      <div className="w-44 shrink-0 self-center rounded-lg border bg-white p-2 shadow-xs sm:self-start">
        <QRCodeCanvas
          ref={canvasRef}
          value={token}
          size={512}
          level="M"
          marginSize={4}
          bgColor="#ffffff"
          fgColor="#0b1220"
          title={`QR code for ${roomName}`}
          style={{ display: "block", width: "100%", height: "auto" }}
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium">Room QR code</p>
          <p className="text-xs text-muted-foreground">
            Generated from the backend-provided QR token. The code encodes the
            exact token value.
          </p>
        </div>

        <div className="flex flex-col gap-1">
          <p className="text-xs font-medium text-muted-foreground">QR token</p>
          <code className="block break-all rounded-md border bg-background px-2.5 py-2 font-mono text-xs">
            {token}
          </code>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDownload}
          >
            <Download aria-hidden="true" />
            Download PNG
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handlePrint}
          >
            <Printer aria-hidden="true" />
            Print
          </Button>
        </div>
      </div>
    </div>
  );
}

RoomQrCode.displayName = "RoomQrCode";

import { VirusScanner, VirusScanResult } from "../interfaces";

const EICAR_SIGNATURE = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";

const ALLOWED_IMAGE_MAGIC: Array<{ mime: string; check: (b: Buffer) => boolean }> = [
  { mime: "image/jpeg", check: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  {
    mime: "image/png",
    check: (b) => b.length >= 4 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  },
  {
    mime: "image/webp",
    check: (b) =>
      b.length >= 12 &&
      b.subarray(0, 4).toString("ascii") === "RIFF" &&
      b.subarray(8, 12).toString("ascii") === "WEBP",
  },
  {
    mime: "application/pdf",
    check: (b) => b.length >= 4 && b.subarray(0, 4).toString("ascii") === "%PDF",
  },
];

export class LocalVirusScanner implements VirusScanner {
  async scanBuffer(buffer: Buffer, filename: string, declaredMime: string): Promise<VirusScanResult> {
    const textSample = buffer.subarray(0, Math.min(buffer.length, 4096)).toString("utf8");

    if (textSample.includes(EICAR_SIGNATURE)) {
      return { clean: false, threatName: "EICAR-Test-File", scanner: "LocalMagicAndSignatureScanner" };
    }

    // Block PE executables (.exe/.dll) and ELF binaries regardless of extension
    if (buffer.length >= 2 && buffer[0] === 0x4d && buffer[1] === 0x5a) {
      return { clean: false, threatName: "Win32.Executable.Blocked", scanner: "LocalMagicAndSignatureScanner" };
    }
    if (buffer.length >= 4 && buffer[0] === 0x7f && buffer[1] === 0x45 && buffer[2] === 0x4c && buffer[3] === 0x46) {
      return { clean: false, threatName: "ELF.Executable.Blocked", scanner: "LocalMagicAndSignatureScanner" };
    }

    // Block embedded scripts / PHP / HTML disguised as media
    const lower = textSample.toLowerCase();
    if (lower.includes("<script") || lower.includes("<?php") || lower.includes("<html")) {
      return { clean: false, threatName: "ActiveScript.Payload", scanner: "LocalMagicAndSignatureScanner" };
    }

    // Verify magic bytes match allowed image/pdf types
    const ext = filename.toLowerCase().split(".").pop() ?? "";
    if (["exe", "bat", "cmd", "ps1", "sh", "js", "html", "svg", "php"].includes(ext)) {
      return { clean: false, threatName: "Disallowed.Extension", scanner: "LocalMagicAndSignatureScanner" };
    }

    const matchedMagic = ALLOWED_IMAGE_MAGIC.find((m) => m.check(buffer));
    if (!matchedMagic || (declaredMime && matchedMagic.mime !== declaredMime)) {
      return { clean: false, threatName: "MimeMagicMismatch", scanner: "LocalMagicAndSignatureScanner" };
    }

    return { clean: true, scanner: "LocalMagicAndSignatureScanner" };
  }
}

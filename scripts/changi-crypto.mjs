#!/usr/bin/env node

import { createCipheriv, createDecipheriv, pbkdf2Sync, randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { stdin, stdout } from "node:process";
import { dirname, resolve, extname } from "node:path";

const ITERATIONS = 600_000;
const KEY_BYTES = 32;
const ALGORITHM = "aes-256-gcm";

function usage() {
  console.error(
    "Usage:\n" +
      "  node scripts/changi-crypto.mjs encrypt <source.html> <output.enc>\n" +
      "  node scripts/changi-crypto.mjs decrypt <source.enc> <output.html>",
  );
  process.exit(1);
}

async function readPassword() {
  if (!stdin.isTTY) {
    let value = "";
    stdin.setEncoding("utf8");
    for await (const chunk of stdin) value += chunk;
    return value.replace(/[\r\n]+$/, "");
  }

  stdout.write("Password: ");
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding("utf8");

  return new Promise((resolve, reject) => {
    let value = "";

    function finish(error) {
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
      if (error) reject(error);
      else resolve(value);
    }

    stdin.on("data", function onData(chunk) {
      for (const character of chunk) {
        if (character === "\r" || character === "\n") {
          stdin.off("data", onData);
          finish();
          return;
        } else if (character === "\u0003") {
          stdin.off("data", onData);
          finish(new Error("Cancelled"));
          return;
        } else if (character === "\u007f") {
          value = value.slice(0, -1);
        } else {
          value += character;
        }
      }
    });
  });
}

function deriveKey(password, salt, iterations) {
  return pbkdf2Sync(password, salt, iterations, KEY_BYTES, "sha256");
}

async function encrypt(sourcePath, outputPath, password) {
  // Encrypt confidential media with the document, never as public standalone files.
  let html = await readFile(sourcePath, "utf8");
  const references = [...new Set([...html.matchAll(/(?:src=["']|url\(["']?)(images\/Changi Airport\/[^"')]+)(?=["')])/g)].map(match => match[1]))];
  const publicFiles = new Set(["Changi_Airport_Header.png", "Changi_Thumbnail.png", "Changi_Thumbnail_big.png", "Changi_Placeholder.svg"]);
  const types = { ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".mp4": "video/mp4", ".webm": "video/webm", ".gif": "image/gif" };
  for (const reference of references) {
    if (publicFiles.has(reference.split("/").pop())) continue;
    const type = types[extname(reference).toLowerCase()];
    if (!type) throw new Error(`Unsupported protected media: ${reference}`);
    const data = await readFile(resolve(dirname(sourcePath), reference));
    html = html.split(reference).join(`data:${type};base64,${data.toString("base64")}`);
  }
  const plaintext = Buffer.from(html);
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = deriveKey(password, salt, ITERATIONS);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const ciphertext = Buffer.concat([encrypted, cipher.getAuthTag()]);

  await writeFile(
    outputPath,
    JSON.stringify({
      version: 1,
      algorithm: "AES-GCM",
      kdf: "PBKDF2-SHA-256",
      iterations: ITERATIONS,
      salt: salt.toString("base64"),
      iv: iv.toString("base64"),
      ciphertext: ciphertext.toString("base64"),
    }),
  );
}

async function decrypt(sourcePath, outputPath, password) {
  const payload = JSON.parse(await readFile(sourcePath, "utf8"));
  const salt = Buffer.from(payload.salt, "base64");
  const iv = Buffer.from(payload.iv, "base64");
  const combined = Buffer.from(payload.ciphertext, "base64");
  const authenticationTag = combined.subarray(combined.length - 16);
  const encrypted = combined.subarray(0, combined.length - 16);
  const key = deriveKey(password, salt, payload.iterations);
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authenticationTag);
  const plaintext = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  await writeFile(outputPath, plaintext);
}

const [mode, sourcePath, outputPath] = process.argv.slice(2);
if (!mode || !sourcePath || !outputPath || !["encrypt", "decrypt"].includes(mode)) {
  usage();
}

const password = await readPassword();
if (!password) throw new Error("A non-empty password is required.");

if (mode === "encrypt") await encrypt(sourcePath, outputPath, password);
else await decrypt(sourcePath, outputPath, password);

console.log(`${mode === "encrypt" ? "Encrypted" : "Decrypted"} ${outputPath}`);

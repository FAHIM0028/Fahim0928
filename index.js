} else if (body && typeof body === "object") {
  const textBody = body.body ? String(body.body) : "";
  const mentions = Array.isArray(body.mentions)
    ? body.mentions.map((m) => (typeof m === "string" ? m : m.id)).filter(Boolean)
    : undefined;

  // ১. আগে টেক্সট মেসেজ যাবে
  if (textBody) {
    sent = await sock.sendMessage(
      target,
      { text: textBody, ...(mentions ? { mentions } : {}) },
      sendOpts
    );
  }

  // ২. তারপর ভিডিও বা ছবি (attachment) নিচে যাবে
  if (body.attachment) {
    let mediaPayload = null;
    let isVideo = false;

    if (Buffer.isBuffer(body.attachment)) {
      mediaPayload = body.attachment;
    } else if (typeof body.attachment === "string" && fs.existsSync(body.attachment)) {
      mediaPayload = fs.readFileSync(body.attachment);
      isVideo = body.attachment.toLowerCase().endsWith(".mp4");
    } else if (body.attachment && typeof body.attachment[Symbol.asyncIterator] === "function") {
      mediaPayload = await streamToBuffer(body.attachment);
      isVideo = true;
    }

    if (mediaPayload) {
      const mediaContent = isVideo
        ? { video: mediaPayload, ...(mentions ? { mentions } : {}) }
        : { image: mediaPayload, ...(mentions ? { mentions } : {}) };

      sent = await sock.sendMessage(target, mediaContent);
    }
  }
}

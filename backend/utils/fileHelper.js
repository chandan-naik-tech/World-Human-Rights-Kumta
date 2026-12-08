const fs = require('fs');
const path = require('path');

/**
 * Safely deletes a locally stored file under /uploads/ (skipped for defaults or read-only Vercel bundles).
 */
const deleteLocalUpload = (fileUrl) => {
  if (!fileUrl || typeof fileUrl !== 'string' || !fileUrl.startsWith('/uploads/')) {
    return;
  }

  if (fileUrl.includes('default-avatar') || fileUrl.includes('default-banner')) {
    return;
  }

  const filename = path.basename(fileUrl);
  const candidatePaths = process.env.VERCEL
    ? [path.join('/tmp', 'uploads', filename)]
    : [path.join(__dirname, '..', 'uploads', filename)];

  for (const filePath of candidatePaths) {
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch (err) {
      // Ignore read-only / missing file errors in serverless environments
      console.warn(`Could not delete file ${filePath}: ${err.message}`);
    }
  }
};

module.exports = { deleteLocalUpload };

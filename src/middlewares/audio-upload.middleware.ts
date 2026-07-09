import multer from "multer";
import { AppError } from "./error.middleware";

const MAX_INLINE_AUDIO_BYTES = 15 * 1024 * 1024;

export const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_INLINE_AUDIO_BYTES,
    files: 1
  },
  fileFilter: (_req, file, callback) => {
    if (file.mimetype.startsWith("audio/")) {
      callback(null, true);
      return;
    }

    callback(new AppError(400, "audio 파일만 업로드할 수 있습니다."));
  }
});
import { Request, Response, NextFunction } from 'express';
import { v2 as cloudinary } from 'cloudinary';
import nodemailer from 'nodemailer';
import { escapeHtml } from '../lib/escapeHtml';

const MAX_TEXT_LENGTH = 2000;
const MAX_AUDIO_BASE64_LENGTH = 7 * 1024 * 1024; // ~5MB of audio once decoded

// Configure Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Configure Nodemailer transporter
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT) || 587,
  secure: process.env.SMTP_SECURE === 'true', // true for 465, false for other ports
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export const submitFeedback = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { rating: rawRating, text: rawText, audioBase64 } = req.body ?? {};
    let audioUrl = '';

    // Validate input
    const rating = rawRating === undefined || rawRating === null || rawRating === '' ? 0 : Number(rawRating);
    if (!Number.isInteger(rating) || rating < 0 || rating > 5) {
      res.status(400).json({ success: false, error: 'Rating must be an integer between 0 and 5' });
      return;
    }
    if (rawText !== undefined && rawText !== null && typeof rawText !== 'string') {
      res.status(400).json({ success: false, error: 'Text must be a string' });
      return;
    }
    const text = (rawText ?? '').trim();
    if (text.length > MAX_TEXT_LENGTH) {
      res.status(400).json({ success: false, error: `Text exceeds maximum length of ${MAX_TEXT_LENGTH} characters` });
      return;
    }
    if (audioBase64 !== undefined && audioBase64 !== null && audioBase64 !== '') {
      if (typeof audioBase64 !== 'string' || !/^data:audio\/[\w.+-]+(;codecs=[^;,]+)?;base64,/.test(audioBase64)) {
        res.status(400).json({ success: false, error: 'Invalid audio format' });
        return;
      }
      if (audioBase64.length > MAX_AUDIO_BASE64_LENGTH) {
        res.status(413).json({ success: false, error: 'Voice note is too large' });
        return;
      }
    }
    if (!rating && !text && !audioBase64) {
      res.status(400).json({ success: false, error: 'Feedback is empty' });
      return;
    }

    console.log(`\n[Feedback API] Received new feedback submission`);
    console.log(`[Feedback API] Rating: ${rating || 'None'}`);
    console.log(`[Feedback API] Text provided: ${text ? 'Yes' : 'No'}`);
    console.log(`[Feedback API] Voice note provided: ${audioBase64 ? 'Yes' : 'No'}`);

    // 1. Upload audio to Cloudinary if provided
    if (audioBase64) {
      // Extract the actual mime type from the data URI (e.g., audio/mp4 for iPhone, audio/webm for Android)
      const mimeTypeMatch = audioBase64.match(/^data:(audio\/[^;]+)/);
      const mimeType = mimeTypeMatch ? mimeTypeMatch[1] : 'video/webm';

      // Cloudinary's parser sometimes rejects data URIs with extra parameters like ';codecs=opus'. 
      const base64Data = audioBase64.replace(/^data:audio\/[^;]+(?:;codecs=[^;]+)?;base64,/, '');
      const cleanDataUri = `data:${mimeType};base64,${base64Data}`;

      console.log(`[Feedback API] Uploading voice note to Cloudinary...`);
      console.log(`[Feedback API] iPhone/Android Format Detected: ${mimeType}`);
      
      const uploadResponse = await cloudinary.uploader.upload(cleanDataUri, {
        resource_type: 'video', // Cloudinary uses 'video' for all audio files
        // Removed format: 'webm' so Cloudinary can process iPhone mp4/m4a automatically
      });
      audioUrl = uploadResponse.secure_url;
      console.log(`[Feedback API] Voice note uploaded successfully: ${audioUrl}`);
    }

    // 2. Send Email
    const mailOptions = {
      from: `"Portfolio Feedback" <${process.env.SMTP_USER}>`,
      to: process.env.NOTIFICATION_EMAIL || process.env.SMTP_USER,
      subject: `New ${rating || 0}-Star Portfolio Feedback!`,
      html: `
        <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eaeaea; border-radius: 10px;">
          <h2 style="color: #2c3e50; border-bottom: 2px solid #3498db; padding-bottom: 10px;">New Portfolio Review</h2>
          
          <p style="font-size: 16px;">
            <strong>⭐ Rating:</strong> 
            <span style="color: #f39c12; font-weight: bold; font-size: 18px;">${rating ? `${rating} / 5 Stars` : 'No Rating'}</span>
          </p>
          
          <div style="background-color: #f9f9f9; padding: 15px; border-left: 4px solid #3498db; margin: 20px 0;">
            <p style="margin: 0;"><strong>💬 Comment:</strong></p>
            <p style="margin: 10px 0 0 0; font-style: italic;">${text ? escapeHtml(text).replace(/\n/g, '<br />') : 'No text comment provided.'}</p>
          </div>

          ${audioUrl ? `
            <div style="margin-top: 30px; text-align: center;">
              <p style="font-size: 16px;">
                🔊 <strong><a href="${escapeHtml(audioUrl)}" style="background-color: #2ecc71; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block;">Click here to listen to the Voice Note</a></strong>
              </p>
            </div>
          ` : ''}
          
          <hr style="border: none; border-top: 1px solid #eaeaea; margin-top: 40px;" />
          <p style="font-size: 12px; color: #888; text-align: center;">This is an automated message from your Portfolio Review System.</p>
        </div>
      `,
    };

    console.log(`[Feedback API] Sending email notification...`);
    try {
      await transporter.sendMail(mailOptions);
      console.log(`[Feedback API] Email sent successfully!`);
    } catch (emailError: any) {
      console.error('\n[Feedback API] ❌ ERROR: Failed to send Nodemailer email!');
      console.error(`[Feedback API] Nodemailer Error Message: ${emailError.message}`);
      console.error(emailError);
      throw emailError;
    }

    res.json({ success: true });
  } catch (error: any) {
    console.error('\n[Feedback API] ERROR during feedback submission:');
    console.error(`[Feedback API] Message: ${error.message}`);
    if (error.http_code) console.error(`[Feedback API] Cloudinary HTTP Code: ${error.http_code}`);
    console.error(error);
    
    next(error);
  }
};

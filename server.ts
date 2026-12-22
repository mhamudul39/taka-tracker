import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import nodemailer from 'nodemailer';

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Middleware for body parsing with size threshold for PDF attachments
  app.use(express.json({ limit: '15mb' }));

  // API healthcheck
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  // API endpoint for sending emails securely (protecting SMTP credentials on server)
  app.post('/api/send-email', async (req: any, res: any) => {
    const { email, subject, html, attachment } = req.body;

    if (!email) {
      return res.status(400).json({ error: 'Recipient email is required' });
    }

    try {
      console.log(`[Email Service] Attempting to send email to ${email}. Subject: "${subject}"`);

      // Initialize transport variables
      const smtpHost = process.env.SMTP_HOST;
      const smtpPort = Number(process.env.SMTP_PORT || 587);
      const smtpUser = process.env.SMTP_USER;
      const smtpPass = process.env.SMTP_PASS;
      const smtpFrom = process.env.SMTP_FROM || '"টাকা-ট্র্যাকার নোটিফায়ার" <no-reply@takatracker.com>';

      let transporter: any;

      // Check if SMTP is configured in environmental variables
      if (smtpHost && smtpUser && smtpPass) {
        transporter = nodemailer.createTransport({
          host: smtpHost,
          port: smtpPort,
          secure: smtpPort === 465,
          auth: {
            user: smtpUser,
            pass: smtpPass,
          },
        });
        console.log(`[Email Service] Using production SMTP configuration: ${smtpHost}:${smtpPort}`);
      } else {
        console.log(`[Email Service] SMTP credentials not configured. Executing visual logging fallback...`);
        // We simulate a robust, logging-based mail delivery response
        transporter = {
          sendMail: async (mailOptions: any) => {
            console.log(`\n================ MOCK EMAIL GENERATION ================`);
            console.log(`FROM: ${mailOptions.from}`);
            console.log(`TO: ${mailOptions.to}`);
            console.log(`SUBJECT: ${mailOptions.subject}`);
            console.log(`HTML SIZE: ${mailOptions.html?.length || 0} chars`);
            if (mailOptions.attachments && mailOptions.attachments.length > 0) {
              console.log(`ATTACHMENTS:`);
              mailOptions.attachments.forEach((att: any, idx: number) => {
                console.log(`  [${idx + 1}] Filename: ${att.filename} (${att.content ? 'Base64 PDF Attachment Validated' : 'No Data'})`);
              });
            }
            console.log(`DELIVERY REPORT: Success simulated via Local Sandbox Provider.`);
            console.log(`=======================================================\n`);
            return { messageId: `local-takatracker-id-${Date.now()}-${Math.floor(Math.random() * 1000)}`, response: '250 2.0.0 OK' };
          }
        };
      }

      const attachments: any[] = [];
      if (attachment && attachment.filename && attachment.content) {
        attachments.push({
          filename: attachment.filename,
          content: Buffer.from(attachment.content, 'base64'),
          contentType: 'application/pdf'
        });
      }

      const mailOptions = {
        from: smtpFrom,
        to: email,
        subject: subject,
        html: html,
        attachments: attachments
      };

      const info = await transporter.sendMail(mailOptions);
      console.log(`[Email Service] Message sent successfully. MessageID: ${info.messageId}`);
      
      return res.status(200).json({ 
        success: true, 
        messageId: info.messageId, 
        response: info.response,
        simulated: !Boolean(smtpHost && smtpUser && smtpPass)
      });
    } catch (error: any) {
      console.error('[Email Service] Failed to send email:', error);
      return res.status(500).json({ error: 'Failed to dispatch email: ' + error.message });
    }
  });

  // Serve static files or load Vite Dev Middleware depending on node environment
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Express server with custom API listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Critical error starting the Express server:", err);
});

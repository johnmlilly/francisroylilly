import { handle } from '@astrojs/cloudflare/handler';
import { Resend } from 'resend';
import { sendCommentAlerts } from './lib/commentAlerts.js';
import { getPostTitles } from './lib/postTitles.js';

// Astro's own Worker entry only exports `fetch`; this one adds the cron
// handler. The schedule is in wrangler.jsonc.
export default {
  fetch: handle,
  async scheduled() {
    await sendCommentAlerts({
      recipients: process.env.COMMENT_ALERT_EMAILS,
      createSender: () => new Resend(process.env.RESEND_API_KEY),
      loadPostTitles: getPostTitles,
      now: new Date(),
    });
  },
} satisfies ExportedHandler<Env>;

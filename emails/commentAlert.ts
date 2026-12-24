import { renderCommentsByPost, type EmailComment } from './commentList.js';
import { renderEmail } from './layout.js';

export function commentAlertEmail(
  comments: readonly EmailComment[],
  postTitles: ReadonlyMap<string, string>
): { subject: string; html: string } {
  const subject = `${comments.length} new comment${comments.length === 1 ? '' : 's'} on Francis's updates`;
  const bodyHtml = renderCommentsByPost(comments, postTitles);

  return { subject, html: renderEmail({ previewText: subject, bodyHtml }) };
}

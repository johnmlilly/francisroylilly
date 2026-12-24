import { describe, expect, it } from 'vitest';
import { confirmSubscriptionEmail } from './confirmSubscription.js';
import { newPostNotificationEmail } from './newPostNotification.js';
import { commentAlertEmail } from './commentAlert.js';
import { weeklyReportEmail } from './weeklyReport.js';

describe('confirmSubscriptionEmail', () => {
  it('greets by escaped first name and links to the confirm URL', () => {
    const { subject, html } = confirmSubscriptionEmail({
      firstName: '<b>Jane</b>',
      confirmUrl: 'https://francisroylilly.com/api/confirm?token=abc',
    });
    expect(subject).toBe('Confirm your subscription');
    expect(html).toContain('Hi &lt;b&gt;Jane&lt;/b&gt;,');
    expect(html).not.toContain('<b>Jane</b>');
    expect(html).toContain('href="https://francisroylilly.com/api/confirm?token=abc"');
  });
});

describe('newPostNotificationEmail', () => {
  it('escapes title and description and includes post and unsubscribe links', () => {
    const { subject, html } = newPostNotificationEmail({
      firstName: 'Jane',
      title: 'Tom & Jerry <3',
      description: 'A "quoted" day',
      postUrl: 'https://francisroylilly.com/blog/tom-and-jerry/',
      unsubscribeUrl: 'https://francisroylilly.com/api/unsubscribe?token=abc',
    });
    expect(subject).toBe('New update: Tom & Jerry <3');
    expect(html).toContain('Tom &amp; Jerry &lt;3');
    expect(html).toContain('A &quot;quoted&quot; day');
    expect(html).not.toContain('<3');
    expect(html).toContain('href="https://francisroylilly.com/blog/tom-and-jerry/"');
    expect(html).toContain('href="https://francisroylilly.com/api/unsubscribe?token=abc"');
  });
});

describe('weeklyReportEmail', () => {
  const noComments = { comments: [], postTitles: new Map<string, string>() };
  const periodStart = new Date('2026-09-10T00:00:00Z');
  const periodEnd = new Date('2026-09-17T00:00:00Z');

  it('reports an empty week without a table', () => {
    const { subject, html } = weeklyReportEmail({ subscribers: [], ...noComments, periodStart, periodEnd });
    expect(subject).toBe('Weekly site report: 0 new subscribers, 0 new comments');
    expect(html).toContain('No new subscribers this week.');
    expect(html).toContain('No new comments this week.');
    expect(html).not.toContain('<th');
  });

  it('lists each subscriber, escaped, with confirmed status', () => {
    const { subject, html } = weeklyReportEmail({
      ...noComments,
      subscribers: [
        {
          firstName: '<b>Jane</b>',
          lastName: 'Doe',
          email: 'jane@example.com',
          createdAt: new Date('2026-09-12T00:00:00Z'),
          confirmedAt: new Date('2026-09-12T01:00:00Z'),
          unsubscribedAt: null,
        },
        {
          firstName: 'Sam',
          lastName: 'Roe',
          email: 'sam@example.com',
          createdAt: new Date('2026-09-13T00:00:00Z'),
          confirmedAt: null,
          unsubscribedAt: null,
        },
      ],
      periodStart,
      periodEnd,
    });

    expect(subject).toBe('Weekly site report: 2 new subscribers, 0 new comments');
    expect(html).toContain('&lt;b&gt;Jane&lt;/b&gt; Doe');
    expect(html).not.toContain('<b>Jane</b>');
    expect(html).toContain('jane@example.com');
    expect(html).toContain('sam@example.com');
    expect(html).toContain('>Confirmed<');
    expect(html).toContain('>Pending<');
  });

  it('excludes churned subscribers from the count but keeps them in the table', () => {
    const { subject, html } = weeklyReportEmail({
      ...noComments,
      subscribers: [
        {
          firstName: 'Jane',
          lastName: 'Doe',
          email: 'jane@example.com',
          createdAt: new Date('2026-09-12T00:00:00Z'),
          confirmedAt: new Date('2026-09-12T01:00:00Z'),
          unsubscribedAt: null,
        },
        {
          firstName: 'Sam',
          lastName: 'Roe',
          email: 'sam@example.com',
          createdAt: new Date('2026-09-13T00:00:00Z'),
          confirmedAt: new Date('2026-09-13T01:00:00Z'),
          unsubscribedAt: new Date('2026-09-14T00:00:00Z'),
        },
      ],
      periodStart,
      periodEnd,
    });

    expect(subject).toBe('Weekly site report: 1 new subscriber, 0 new comments');
    expect(html).toContain('1 also unsubscribed');
    expect(html).toContain('sam@example.com');
    expect(html).toContain('>Unsubscribed<');
  });

  it('lists the comments under their post', () => {
    const { subject, html } = weeklyReportEmail({
      subscribers: [],
      comments: [{ postSlug: 'a-post', name: 'Sam', message: 'Praying' }],
      postTitles: new Map([['a-post', 'A post']]),
      periodStart,
      periodEnd,
    });
    expect(subject).toBe('Weekly site report: 0 new subscribers, 1 new comment');
    expect(html).toContain('>A post</h2>');
    expect(html).toContain('Praying');
    expect(html).not.toContain('No new comments');
  });
});

describe('commentAlertEmail', () => {
  const postTitles = new Map([
    ['first', 'Tom & Jerry'],
    ['second', 'Second post'],
  ]);

  it('shows one comment, escaped, with its line breaks and a link to the post', () => {
    const { subject, html } = commentAlertEmail(
      [{ postSlug: 'first', name: '<b>Jane</b>', message: 'Line <1>\nLine 2' }],
      postTitles
    );
    expect(subject).toBe("1 new comment on Francis's updates");
    expect(html).toContain('&lt;b&gt;Jane&lt;/b&gt;');
    expect(html).toContain('Line &lt;1&gt;<br />Line 2');
    expect(html).toContain('>Tom &amp; Jerry</h2>');
    expect(html).toContain('href="https://francisroylilly.com/blog/first/"');
  });

  it('groups comments under one heading per post', () => {
    const { subject, html } = commentAlertEmail(
      [
        { postSlug: 'first', name: 'Jane', message: 'One' },
        { postSlug: 'second', name: 'Sam', message: 'Two' },
        { postSlug: 'first', name: 'Ann', message: 'Three' },
      ],
      postTitles
    );
    expect(subject).toBe("3 new comments on Francis's updates");
    expect(html.match(/<h2/g)).toHaveLength(2);
    expect(html.indexOf('Three')).toBeLessThan(html.indexOf('Second post'));
  });

  it('never links or prints a slug that is not a published post', () => {
    const { html } = commentAlertEmail(
      [{ postSlug: '"><a href="https://evil.example">', name: 'Jane', message: 'Hi' }],
      postTitles
    );
    expect(html).toContain('>Unknown post</h2>');
    expect(html).not.toContain('evil.example');
    expect(html).not.toContain('<a ');
  });
});

import { Resend } from 'resend';
import { escapeHtml, type ServerMonthlySpendBand } from './validation';

export interface ResendConfig {
  apiKey?: string;
  fromEmail?: string;
}

export interface LeadConfirmationEmailInput {
  toEmail: string;
  companyName: string | null;
  jobRole: string | null;
  monthlyLlmSpendBand: ServerMonthlySpendBand | null;
  reportUrl: string | null;
}

export type EmailDispatchResult =
  | { status: 'sent'; messageId: string; message: string }
  | { status: 'not_configured'; message: string }
  | { status: 'failed'; message: string };

const SPEND_BAND_LABELS: Record<ServerMonthlySpendBand, string> = {
  under_500: 'Under $500 / month',
  '500_2500': '$500 – $2,500 / month',
  '2500_10000': '$2,500 – $10,000 / month',
  '10000_50000': '$10,000 – $50,000 / month',
  over_50000: 'Over $50,000 / month',
  not_sure: 'Not sure yet',
};

function buildEmailContent(input: LeadConfirmationEmailInput): {
  subject: string;
  html: string;
  text: string;
} {
  const subject = 'Your TokenWise LLM Cost Analysis Confirmation';
  const greetingName = input.companyName ? escapeHtml(input.companyName) : 'there';
  const plainGreeting = input.companyName ? input.companyName : 'there';

  const detailsHtml: string[] = [];
  const detailsText: string[] = [];

  if (input.companyName) {
    detailsHtml.push(
      `<li><strong>Company:</strong> ${escapeHtml(input.companyName)}</li>`
    );
    detailsText.push(`- Company: ${input.companyName}`);
  }
  if (input.jobRole) {
    detailsHtml.push(`<li><strong>Role:</strong> ${escapeHtml(input.jobRole)}</li>`);
    detailsText.push(`- Role: ${input.jobRole}`);
  }
  if (input.monthlyLlmSpendBand) {
    const label = SPEND_BAND_LABELS[input.monthlyLlmSpendBand];
    detailsHtml.push(
      `<li><strong>Estimated Monthly LLM Spend:</strong> ${escapeHtml(label)}</li>`
    );
    detailsText.push(`- Estimated Monthly LLM Spend: ${label}`);
  }

  const hasAbsoluteReportUrl =
    input.reportUrl !== null && /^https?:\/\//i.test(input.reportUrl);

  const reportBlockHtml = hasAbsoluteReportUrl
    ? `<p style="margin:24px 0;">
        <a href="${escapeHtml(input.reportUrl!)}"
           style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:10px;">
          Open Your TokenWise Analysis
        </a>
      </p>
      <p style="font-size:12px;color:#64748b;word-break:break-all;">
        Report link: ${escapeHtml(input.reportUrl!)}
      </p>`
    : `<p style="margin:20px 0;color:#cbd5e1;">
        You can revisit the TokenWise Model Comparator &amp; Monthly Cost Calculator anytime to refine your workloads and routing plan.
      </p>`;

  const reportBlockText = hasAbsoluteReportUrl
    ? `\nOpen your TokenWise analysis:\n${input.reportUrl}\n`
    : '\nYou can revisit the TokenWise Model Comparator & Monthly Cost Calculator anytime to refine your workloads.\n';

  const summaryHtml =
    detailsHtml.length > 0
      ? `<div style="margin:20px 0;padding:16px;border-radius:12px;background:#0f172a;border:1px solid #1e293b;">
          <p style="margin:0 0 8px 0;font-size:13px;font-weight:600;color:#e2e8f0;">Submitted Details</p>
          <ul style="margin:0;padding-left:18px;color:#cbd5e1;font-size:14px;line-height:1.6;">
            ${detailsHtml.join('\n            ')}
          </ul>
        </div>`
      : '';

  const summaryText =
    detailsText.length > 0 ? `\nSubmitted Details:\n${detailsText.join('\n')}\n` : '';

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#060919;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#f1f5f9;">
    <div style="max-width:560px;margin:0 auto;background:#0b1126;border:1px solid #1e293b;border-radius:16px;padding:32px;">
      <p style="margin:0;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#818cf8;">TokenWise · LLM Cost Optimizer</p>
      <h1 style="margin:12px 0 16px 0;font-size:22px;color:#ffffff;">We received your request</h1>
      <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#cbd5e1;">
        Hi ${greetingName}, thank you for submitting your details to TokenWise. Your cost optimization request has been saved.
      </p>
      ${summaryHtml}
      ${reportBlockHtml}
      <hr style="border:none;border-top:1px solid #1e293b;margin:24px 0;" />
      <p style="margin:0;font-size:12px;color:#64748b;line-height:1.5;">
        You received this transactional email because this address was submitted on TokenWise. If this wasn't you, you can safely ignore this message.
      </p>
    </div>
  </body>
</html>`;

  const text = [
    'TokenWise — LLM Cost Optimizer',
    '',
    `Hi ${plainGreeting},`,
    '',
    'Thank you for submitting your details to TokenWise. Your cost optimization request has been saved.',
    summaryText,
    reportBlockText,
    'If this was not you, you can safely ignore this message.',
  ].join('\n');

  return { subject, html, text };
}

/**
 * Sends a confirmation email via Resend.
 * Keeps RESEND_API_KEY strictly server-side and NEVER reports success if email was not sent.
 */
export async function sendLeadConfirmationEmail(
  input: LeadConfirmationEmailInput,
  config: ResendConfig
): Promise<EmailDispatchResult> {
  const apiKey = config.apiKey?.trim();
  const fromEmail = config.fromEmail?.trim();

  if (!apiKey || !fromEmail) {
    return {
      status: 'not_configured',
      message:
        'Confirmation email was not sent because RESEND_API_KEY or RESEND_FROM_EMAIL is not configured on the server.',
    };
  }

  try {
    const resend = new Resend(apiKey);
    const { subject, html, text } = buildEmailContent(input);

    const { data, error } = await resend.emails.send({
      from: fromEmail,
      to: [input.toEmail],
      subject,
      html,
      text,
    });

    if (error || !data?.id) {
      return {
        status: 'failed',
        message:
          'Your request was saved, but the confirmation email could not be delivered right now.',
      };
    }

    return {
      status: 'sent',
      messageId: data.id,
      message: `Confirmation email sent to ${input.toEmail}.`,
    };
  } catch {
    return {
      status: 'failed',
      message:
        'Your request was saved, but the confirmation email service encountered an error.',
    };
  }
}

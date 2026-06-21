import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { AiAnalysisResult } from '../ai/ai.service';
import { CreateContactDto } from '../contact/dto/create-contact.dto';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter | null = null;

  constructor() {
    if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
      this.transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT || '587', 10),
        secure: process.env.SMTP_SECURE === 'true',
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });
    } else {
      this.logger.warn(
        'SMTP is not configured (.env). Emails will be logged instead of sent.',
      );
    }
  }

  async sendContactNotifications(
    dto: CreateContactDto,
    analysis: AiAnalysisResult,
  ): Promise<{ ownerEmailSent: boolean; userEmailSent: boolean }> {
    const ownerEmail = process.env.SITE_OWNER_EMAIL;
    const from = process.env.MAIL_FROM || process.env.SMTP_USER;

    const ownerSubject = `Новая заявка с сайта: ${dto.name} [${analysis.requestType}/${analysis.sentiment}]`;
    const ownerHtml = `
      <h2>Новое обращение с лендинга</h2>
      <p><b>Имя:</b> ${dto.name}</p>
      <p><b>Телефон:</b> ${dto.phone}</p>
      <p><b>Email:</b> ${dto.email}</p>
      <p><b>Комментарий:</b> ${dto.comment}</p>
      <hr/>
      <p><b>AI-анализ (${analysis.aiProvider}):</b></p>
      <p>Тональность: ${analysis.sentiment}</p>
      <p>Тип запроса: ${analysis.requestType}</p>
    `;

    const userSubject = 'Спасибо за обращение!';
    const userHtml = `
      <p>Здравствуйте, ${dto.name}!</p>
      <p>${analysis.suggestedReply}</p>
      <p>Это копия вашего сообщения: «${dto.comment}»</p>
    `;

    const ownerEmailSent = await this.safeSend({
      from,
      to: ownerEmail,
      subject: ownerSubject,
      html: ownerHtml,
    });

    const userEmailSent = await this.safeSend({
      from,
      to: dto.email,
      subject: userSubject,
      html: userHtml,
    });

    return { ownerEmailSent, userEmailSent };
  }

  /**
   * Sends mail if SMTP is configured; otherwise logs the email content.
   * Never throws — email failure must not break the contact API response.
   */
  private async safeSend(mailOptions: nodemailer.SendMailOptions): Promise<boolean> {
    if (!this.transporter) {
      this.logger.log(
        `[MAIL:DRY-RUN] to=${mailOptions.to} subject="${mailOptions.subject}"`,
      );
      return false;
    }
    try {
      await this.transporter.sendMail(mailOptions);
      return true;
    } catch (error: any) {
      this.logger.error(`Failed to send email to ${mailOptions.to}: ${error.message}`);
      return false;
    }
  }
}

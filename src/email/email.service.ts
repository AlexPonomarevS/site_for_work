import type { Letter } from '../auth/user-token.service';
import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
interface Transporter {
  sendMail(message: {
    from?: string;
    to?: string;
    subject: string;
    text?: string;
    html?: string;
  }): Promise<unknown>;
}
const mailer = nodemailer as {
  createTransport(options: Record<string, unknown>): Transporter;
};

@Injectable()
export class EmailService {
  private transporter: Transporter;
  private readonly logger = new Logger(EmailService.name);

  async sendAccess({ to, purpose, token }: Letter) {
    const subject = {
      ACTIVATION: 'Активация учётной записи',
      PASSWORD_RESET: 'Восстановление пароля',
      EMAIL_CHANGE: 'Подтверждение нового Email',
      EMAIL_CHANGED: 'Email учётной записи изменён',
    }[purpose];
    const notice =
      'Если вы не ожидали этого письма, свяжитесь с администратором.';
    let text = subject,
      html = '<h1>' + subject + '</h1>';
    if (purpose !== 'EMAIL_CHANGED') {
      const base = new URL(process.env.APP_URL ?? 'http://localhost:3000');
      if (
        base.protocol !== 'https:' &&
        !(
          base.protocol === 'http:' &&
          ['localhost', '127.0.0.1'].includes(base.hostname) &&
          process.env.NODE_ENV !== 'production'
        )
      )
        throw Error('APP_URL');
      const path = {
        ACTIVATION: 'activate',
        PASSWORD_RESET: 'reset-password',
        EMAIL_CHANGE: 'confirm-email',
      }[purpose];
      const url = new URL('/account/' + path + '#' + token, base.origin).href;
      const ttl = purpose === 'PASSWORD_RESET' ? '30 минут' : '24 часа';
      text += '\n' + url + '\nСсылка действует ' + ttl;
      html +=
        '<p><a href="' +
        url +
        '">Продолжить</a></p><p>Ссылка действует ' +
        ttl +
        '</p>';
    }

    await this.transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to,
      subject,
      text: text + '\n' + notice,
      html: html + '<p>' + notice + '</p>',
    });
  }
  constructor() {
    // Настройте параметры SMTP через переменные окружения
    this.transporter = mailer.createTransport(
      process.env.NODE_ENV === 'test'
        ? { streamTransport: true, buffer: true }
        : {
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT),
            secure: process.env.SMTP_SECURE === 'true', // true для 465 порта и т.п.
            auth: {
              user: process.env.SMTP_USER,
              pass: process.env.SMTP_PASS,
            },
          },
    );
  }

  // Метод для уведомления основной почты компании о новой заявке
  async sendNewApplicationNotification(application: {
    id: number;
    name: string;
    description: string;
    // можно добавить другие поля, если нужно показать дату и т.п.
  }): Promise<void> {
    const mailOptions = {
      from: process.env.EMAIL_FROM, // адрес отправителя (например, noreply@company.com)
      to: process.env.MAIN_COMPANY_EMAIL, // основной адрес компании, куда отправляем оповещение
      subject: `Новая заявка №${application.id}: ${application.name}`,
      text: `Создана новая заявка.\n\nНазвание: ${application.name}\nОписание: ${application.description}`,
    };

    try {
      await this.transporter.sendMail(mailOptions);
      this.logger.log(
        `Уведомление о новой заявке отправлено на ${process.env.MAIN_COMPANY_EMAIL}`,
      );
    } catch (error) {
      this.logger.error('Ошибка при отправке email для новой заявки', error);
      throw error;
    }
  }

  // Метод для уведомления владельца заявки об обновлении (изменение статуса, добавление заметки)
  async sendApplicationUpdateNotification(
    recipientEmail: string,
    application: { id: number; name: string; status: string },
    updateType: 'status' | 'note',
    extraText?: string,
  ): Promise<void> {
    let subject = '';
    let text = '';

    if (updateType === 'status') {
      subject = `Изменён статус заявки №${application.id}`;
      text = `Статус заявки "${application.name}" изменён на: ${application.status}\n`;
    } else if (updateType === 'note') {
      subject = `Добавлена заметка к заявке №${application.id}`;
      text = `В заявку "${application.name}" добавлена новая заметка.\n`;
    }

    // Если передан дополнительный текст, добавим его в тело письма
    if (extraText) {
      text += `\n${extraText}`;
    }

    const mailOptions = {
      from: process.env.EMAIL_FROM,
      to: recipientEmail,
      subject,
      text,
    };

    try {
      await this.transporter.sendMail(mailOptions);
      this.logger.log(
        `Уведомление отправлено владельцу заявки (${recipientEmail}).`,
      );
    } catch (error) {
      this.logger.error(
        'Ошибка при отправке email-уведомления владельцу заявки',
        error,
      );
      throw error;
    }
  }
}

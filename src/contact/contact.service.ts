import { Injectable, Logger } from '@nestjs/common';
import { CreateContactDto } from './dto/create-contact.dto';
import { AiService } from '../ai/ai.service';
import { MailService } from '../mail/mail.service';
import { FileStorageService } from '../storage/file-storage.service';

@Injectable()
export class ContactService {
  private readonly logger = new Logger(ContactService.name);

  constructor(
    private readonly aiService: AiService,
    private readonly mailService: MailService,
    private readonly storage: FileStorageService,
  ) {}

  async handleContactSubmission(dto: CreateContactDto) {
    // 1. AI analysis (sentiment + classification + suggested reply)
    const analysis = await this.aiService.analyzeComment(dto.comment, dto.name);

    // 2. Email notifications (owner + copy to user)
    const emailResult = await this.mailService.sendContactNotifications(
      dto,
      analysis,
    );

    // 3. Persist contact + update metrics
    this.storage.appendContact({
      name: dto.name,
      phone: dto.phone,
      email: dto.email,
      comment: dto.comment,
      source: dto.source || 'unknown',
      analysis,
      emailResult,
    });

    this.storage.recordMetric({
      success: true,
      sentiment: analysis.sentiment,
      requestType: analysis.requestType,
    });

    return {
      success: true,
      message: 'Ваше сообщение получено. Мы скоро свяжемся с вами!',
      data: {
        analysis: {
          sentiment: analysis.sentiment,
          requestType: analysis.requestType,
          aiProvider: analysis.aiProvider,
        },
        notifications: emailResult,
      },
    };
  }
}

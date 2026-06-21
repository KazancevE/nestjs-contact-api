import { Module } from '@nestjs/common';
import { ContactController } from './contact.controller';
import { ContactService } from './contact.service';
import { AiModule } from '../ai/ai.module';
import { MailModule } from '../mail/mail.module';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [AiModule, MailModule, StorageModule],
  controllers: [ContactController],
  providers: [ContactService],
})
export class ContactModule {}

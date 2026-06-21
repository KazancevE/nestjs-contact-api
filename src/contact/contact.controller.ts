import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CreateContactDto } from './dto/create-contact.dto';
import { ContactService } from './contact.service';
import { FileRateLimitGuard } from '../common/guards/rate-limit.guard';

@ApiTags('contact')
@Controller('api/contact')
export class ContactController {
  constructor(private readonly contactService: ContactService) {}

  @Post()
  @UseGuards(FileRateLimitGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Submit contact form',
    description:
      'Validates the message, runs AI sentiment/type analysis, sends email notifications to the owner and a copy to the user, and logs the request.',
  })
  @ApiResponse({ status: 200, description: 'Message processed successfully' })
  @ApiResponse({ status: 422, description: 'Validation error' })
  @ApiResponse({ status: 429, description: 'Too many requests (rate limited)' })
  async submitContact(@Body() dto: CreateContactDto) {
    return this.contactService.handleContactSubmission(dto);
  }
}

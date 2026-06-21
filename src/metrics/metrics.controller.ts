import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { FileStorageService } from '../storage/file-storage.service';

@ApiTags('metrics')
@Controller('api/metrics')
export class MetricsController {
  constructor(private readonly storage: FileStorageService) {}

  @Get()
  @ApiOperation({ summary: 'Contact form statistics (file-based storage)' })
  getMetrics() {
    return this.storage.getMetrics();
  }
}

import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

@ApiTags('health')
@Controller('api/health')
export class HealthController {
  private readonly startedAt = Date.now();

  @Get()
  @ApiOperation({ summary: 'Service health check' })
  check() {
    return {
      status: 'ok',
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      timestamp: new Date().toISOString(),
      env: process.env.NODE_ENV || 'development',
      aiProvider: process.env.AI_PROVIDER || 'none',
      mailConfigured: !!(process.env.SMTP_HOST && process.env.SMTP_USER),
    };
  }
}

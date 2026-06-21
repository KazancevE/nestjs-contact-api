import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateContactDto {
  @ApiProperty({ example: 'Ivan Petrov' })
  @IsString()
  @IsNotEmpty({ message: 'Name is required' })
  @MinLength(2, { message: 'Name must be at least 2 characters' })
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: '+79991234567' })
  @IsString()
  @IsNotEmpty({ message: 'Phone is required' })
  @Matches(/^\+?[0-9\s\-()]{7,20}$/, {
    message: 'Phone number format is invalid',
  })
  phone: string;

  @ApiProperty({ example: 'ivan@example.com' })
  @IsEmail({}, { message: 'Email format is invalid' })
  @IsNotEmpty({ message: 'Email is required' })
  email: string;

  @ApiProperty({
    example: 'Здравствуйте! Хочу обсудить разработку лендинга.',
  })
  @IsString()
  @IsNotEmpty({ message: 'Comment is required' })
  @MinLength(5, { message: 'Comment must be at least 5 characters' })
  @MaxLength(2000)
  comment: string;

  @ApiProperty({ required: false, example: 'landing-page' })
  @IsOptional()
  @IsString()
  source?: string;
}

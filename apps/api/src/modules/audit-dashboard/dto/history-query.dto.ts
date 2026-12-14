import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsOptional, IsUUID } from 'class-validator';

export class HistoryQueryDto {
  @ApiPropertyOptional({
    description:
      'Id periode yang diminta, dipisah koma. Kosongkan untuk semua periode.',
    example: 'uuid-a,uuid-b',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? value
          .split(',')
          .map((part) => part.trim())
          .filter(Boolean)
      : (value as string[]),
  )
  @ArrayMaxSize(200)
  @IsUUID('4', { each: true })
  periodIds?: string[];
}

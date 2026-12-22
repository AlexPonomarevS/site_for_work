import { IsInt, Min, Max } from 'class-validator';
export class PageDto {
  @IsInt() @Min(0) @Max(2147483647) skip = 0;
  @IsInt() @Min(1) @Max(100) take = 25;
}

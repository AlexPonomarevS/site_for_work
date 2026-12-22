import { IsString, Length } from 'class-validator';
export class OrganizationDto {
  @IsString() @Length(1, 200) name: string;
}

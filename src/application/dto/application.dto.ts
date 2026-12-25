import {
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  Min,
} from 'class-validator';
import { ApplicationPriority, ApplicationStatus, NoteVisibility, ResolutionType } from '@prisma/client';

export class CreateApplicationDto {
  @IsInt() @Min(1) organizationId: number;
  @IsString() @Length(1, 200) title: string;
  @IsString() @Length(1, 10000) description: string;
  @IsString() @Length(1, 150) requesterName: string;
  @IsString() @Length(1, 30) requesterPhone: string;
  @IsOptional() @IsEmail() requesterEmail?: string;
  @IsString() @Length(1, 100) room: string;
  @IsOptional() @IsString() @MaxLength(200) equipmentName?: string;
  @IsOptional() @IsString() @MaxLength(200) inventoryNumber?: string;
  @IsOptional() @IsString() @MaxLength(200) serialNumber?: string;
  @IsOptional() @IsInt() @Min(1) assigneeId?: number;
}

export class UpdateApplicationDetailsDto {
  @IsOptional() @IsString() @Length(1, 200) title?: string;
  @IsOptional() @IsString() @Length(1, 10000) description?: string;
  @IsOptional() @IsString() @Length(1, 150) requesterName?: string;
  @IsOptional() @IsString() @Length(1, 30) requesterPhone?: string;
  @IsOptional() @IsEmail() requesterEmail?: string;
  @IsOptional() @IsString() @Length(1, 100) room?: string;
  @IsOptional() @IsString() @MaxLength(200) equipmentName?: string;
  @IsOptional() @IsString() @MaxLength(200) inventoryNumber?: string;
  @IsOptional() @IsString() @MaxLength(200) serialNumber?: string;
  @IsInt() @Min(1) version: number;
}

export class ChangePriorityDto {
  @IsEnum(ApplicationPriority) priority: ApplicationPriority;
  @IsOptional() @IsString() @MaxLength(1000) reason?: string;
  @IsInt() @Min(1) version: number;
}

export class ChangeDueDateDto {
  @IsOptional() @IsDateString() dueDate?: string | null;
  @IsOptional() @IsString() @MaxLength(1000) reason?: string;
  @IsInt() @Min(1) version: number;
}

export class ChangeAssigneeDto {
  @IsOptional() @IsInt() @Min(1) assigneeId?: number | null;
  @IsOptional() @IsString() @MaxLength(1000) reason?: string;
  @IsInt() @Min(1) version: number;
}

export class FinishDiagnosticsDto {
  @IsEnum(ResolutionType) resolutionType: ResolutionType;
  @IsInt() @Min(1) version: number;
}

export class VersionDto {
  @IsInt() @Min(1) version: number;
}

export class CreateNoteDto {
  @IsString() @Length(1, 5000) content: string;
  @IsEnum(NoteVisibility) visibility: NoteVisibility;
}

export class ApplicationQueryDto {
  @IsOptional() @IsInt() @Min(1) page = 1;
  @IsOptional() @IsInt() @Min(1) limit = 20;
  @IsOptional() @IsEnum(ApplicationStatus) status?: ApplicationStatus;
  @IsOptional() @IsEnum(ApplicationPriority) priority?: ApplicationPriority;
  @IsOptional() archived = false;
  @IsOptional() overdue = false;
  @IsOptional() @IsString() @MaxLength(200) search?: string;
}

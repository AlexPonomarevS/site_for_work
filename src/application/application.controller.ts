import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { RequirePermission } from '../auth/access.decorator';
import type { AuthenticatedUser } from '../auth/session';
import { idPipe } from '../common/pipes/id.pipe';
import { input } from '../common/pipes/input.pipe';
import { ApplicationService } from './application.service';
import { ApplicationQueryDto, ChangeAssigneeDto, ChangeDueDateDto, ChangePriorityDto, CreateApplicationDto, CreateNoteDto, FinishDiagnosticsDto, UpdateApplicationDetailsDto, VersionDto } from './dto/application.dto';

@Controller('api/applications')
export class ApplicationController {
  constructor(private readonly service: ApplicationService) {}
  @Get() @RequirePermission('APPLICATION_READ') list(@Req() req: { user: AuthenticatedUser }, @Query(input(ApplicationQueryDto)) query: ApplicationQueryDto) { return this.service.list(req.user, query); }
  @Get(':id') @RequirePermission('APPLICATION_READ') get(@Req() req: { user: AuthenticatedUser }, @Param('id', idPipe) id: number) { return this.service.get(id, req.user); }
  @Post() @RequirePermission('APPLICATION_CREATE') create(@Req() req: { user: AuthenticatedUser }, @Body(input(CreateApplicationDto)) dto: CreateApplicationDto) { return this.service.create(req.user, dto); }
  @Patch(':id/details') @RequirePermission('APPLICATION_EDIT') details(@Req() req: { user: AuthenticatedUser }, @Param('id', idPipe) id: number, @Body(input(UpdateApplicationDetailsDto)) dto: UpdateApplicationDetailsDto) { return this.service.updateDetails(id, req.user, dto); }
  @Patch(':id/priority') @RequirePermission('APPLICATION_PRIORITY_EDIT') priority(@Req() req: { user: AuthenticatedUser }, @Param('id', idPipe) id: number, @Body(input(ChangePriorityDto)) dto: ChangePriorityDto) { return this.service.setPriority(id, req.user, dto); }
  @Patch(':id/due-date') @RequirePermission('APPLICATION_DUE_DATE_EDIT') dueDate(@Req() req: { user: AuthenticatedUser }, @Param('id', idPipe) id: number, @Body(input(ChangeDueDateDto)) dto: ChangeDueDateDto) { return this.service.setDueDate(id, req.user, dto); }
  @Patch(':id/assignee') @RequirePermission('APPLICATION_ASSIGNEE_EDIT') assignee(@Req() req: { user: AuthenticatedUser }, @Param('id', idPipe) id: number, @Body(input(ChangeAssigneeDto)) dto: ChangeAssigneeDto) { return this.service.assign(id, req.user, dto); }
  @Post(':id/start-diagnostics') @HttpCode(200) @RequirePermission('APPLICATION_WORK') start(@Req() req: { user: AuthenticatedUser }, @Param('id', idPipe) id: number, @Body(input(VersionDto)) dto: VersionDto) { return this.service.startDiagnostics(id, req.user, dto); }
  @Post(':id/finish-diagnostics') @HttpCode(200) @RequirePermission('APPLICATION_WORK') finish(@Req() req: { user: AuthenticatedUser }, @Param('id', idPipe) id: number, @Body(input(FinishDiagnosticsDto)) dto: FinishDiagnosticsDto) { return this.service.finishDiagnostics(id, req.user, dto); }
  @Post(':id/close') @HttpCode(200) @RequirePermission('APPLICATION_CLOSE') close(@Req() req: { user: AuthenticatedUser }, @Param('id', idPipe) id: number, @Body(input(VersionDto)) dto: VersionDto) { return this.service.close(id, req.user, dto); }
  @Post(':id/reopen') @HttpCode(200) @RequirePermission('APPLICATION_REOPEN') reopen(@Req() req: { user: AuthenticatedUser }, @Param('id', idPipe) id: number, @Body(input(VersionDto)) dto: VersionDto) { return this.service.reopen(id, req.user, dto); }
  @Post(':id/archive') @HttpCode(200) @RequirePermission('APPLICATION_ARCHIVE') archive(@Req() req: { user: AuthenticatedUser }, @Param('id', idPipe) id: number, @Body(input(VersionDto)) dto: VersionDto) { return this.service.archive(id, req.user, dto); }
  @Post(':id/unarchive') @HttpCode(200) @RequirePermission('APPLICATION_UNARCHIVE') unarchive(@Req() req: { user: AuthenticatedUser }, @Param('id', idPipe) id: number, @Body(input(VersionDto)) dto: VersionDto) { return this.service.unarchive(id, req.user, dto); }
  @Post(':id/notes') @RequirePermission('NOTE_PUBLIC_ADD') note(@Req() req: { user: AuthenticatedUser }, @Param('id', idPipe) id: number, @Body(input(CreateNoteDto)) dto: CreateNoteDto) { return this.service.addNote(id, req.user, dto); }
}


import { Body, Controller, Header, Patch, Req } from '@nestjs/common';
import { Authenticated } from '../auth/access.decorator';
import type { AuthenticatedUser } from '../auth/session';
import { input } from '../common/pipes/input.pipe';
import { EmailNotificationsDto } from './dto/create-user.dto';
import { UserService } from './user.service';

@Controller('api/profile')
export class ProfileController {
  constructor(private readonly users: UserService) {}

  @Patch('email-notifications')
  @Authenticated()
  @Header('Cache-Control', 'no-store')
  updateEmailNotifications(
    @Req() req: { user: AuthenticatedUser },
    @Body(input(EmailNotificationsDto)) dto: EmailNotificationsDto,
  ) {
    return this.users.setEmailNotifications(req.user.id, dto.enabled);
  }
}

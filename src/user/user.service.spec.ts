import { UserService } from './user.service';

describe('UserService email notifications', () => {
  it('enables email notifications for the current user', async () => {
    const update = jest.fn().mockResolvedValue({ emailNotificationsEnabled: true });
    const service = new UserService({ getPrismaClient: () => ({ user: { update } }) } as any);

    await expect(service.setEmailNotifications(4, true)).resolves.toEqual({ emailNotificationsEnabled: true });
    expect(update).toHaveBeenCalledWith({
      where: { id: 4 },
      data: { emailNotificationsEnabled: true },
      select: { emailNotificationsEnabled: true },
    });
  });

  it('disables email notifications without changing unrelated profile data', async () => {
    const update = jest.fn().mockResolvedValue({ emailNotificationsEnabled: false });
    const service = new UserService({ getPrismaClient: () => ({ user: { update } }) } as any);

    await service.setEmailNotifications(9, false);

    expect(update.mock.calls[0][0].data).toEqual({ emailNotificationsEnabled: false });
    expect(update.mock.calls[0][0].data).not.toHaveProperty('email');
  });
});

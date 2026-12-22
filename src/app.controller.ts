import { Controller, Get, Render, Req, UseFilters } from '@nestjs/common';
import { Public, RequirePermission } from './auth/access.decorator';
import { HtmlAccessFilter } from './auth/html-access.filter';
import { Request } from 'express';

@UseFilters(HtmlAccessFilter)
@Controller()
export class AppController {
  @Public()
  @Get('/')
  @Render('home')
  getHomePage(@Req() req: Request) {
    return { title: 'Home', pageType: 'home', user: req.user };
  }

  @Public()
  @Get('/servicecenter')
  @Render('servicecenter')
  getServicePage(@Req() req: Request) {
    return {
      title: 'ServiceCenter',
      pageType: 'servicecenter',
      user: req.user,
    };
  }

  // 05.1: Trainer temporarily disabled.
  // @Get('/trainer')
  // @Render('trainer')
  // getTrainerPage(@Req() req: Request) {
  //   return { title: 'Trainer', pageType: 'trainer', user: req.user };
  // }

  @Public()
  @Get('/techsupport')
  @Render('techsupport')
  getTechsupportPage(@Req() req: Request) {
    return {
      title: 'Technical support',
      pageType: 'techsupport',
      user: req.user,
    };
  }

  @Public()
  @Get('/authorization')
  @Render('authorization')
  getAuthorizationPage(@Req() req: Request) {
    return {
      title: 'Authorization',
      pageType: 'authorization',
      user: req.user,
    };
  }

  @Public()
  @Get('/servicecenter/activity')
  @Render('activity')
  getActivityPage(@Req() req: Request) {
    return { title: 'Activity', pageType: 'activity', user: req.user };
  }

  @Public()
  @Get('/servicecenter/certificatessc')
  @Render('certificatessc')
  getCertificatesSCPage(@Req() req: Request) {
    return {
      title: 'CertificatesSC',
      pageType: 'certificatessc',
      user: req.user,
    };
  }

  @Public()
  @Get('/servicecenter/authorizationsc')
  @Render('authorizationsc')
  getAuthorizationSCPage(@Req() req: Request) {
    return {
      title: 'AuthorizationSC',
      pageType: 'authorizationsc',
      user: req.user,
    };
  }

  @Public()
  @Get('/servicecenter/gratitudes')
  @Render('gratitudes')
  getGratitudesPage(@Req() req: Request) {
    return { title: 'Gratitudes', pageType: 'gratitudes', user: req.user };
  }

  @Public()
  @Get('/techsupport/szi_skzi')
  @Render('szi_skzi')
  getSZISKZIPage(@Req() req: Request) {
    return { title: 'SZI, SKZI', pageType: 'szi_skzi', user: req.user };
  }

  @Public()
  @Get('/techsupport/mfu')
  @Render('mfu')
  getMFUPage(@Req() req: Request) {
    return { title: 'MFU', pageType: 'mfu', user: req.user };
  }

  @Public()
  @Get('/techsupport/ARM')
  @Render('ARM')
  getARMPage(@Req() req: Request) {
    return { title: 'ARM', pageType: 'ARM', user: req.user };
  }

  @Public()
  @Get('/techsupport/PSPD')
  @Render('PSPD')
  getPSPDPage(@Req() req: Request) {
    return { title: 'PSPD', pageType: 'PSPD', user: req.user };
  }

  @Public()
  @Get('/techsupport/UPS')
  @Render('UPS')
  getUPSPage(@Req() req: Request) {
    return { title: 'UPS', pageType: 'UPS', user: req.user };
  }

  @RequirePermission('APPLICATION_READ')
  @Get('/application')
  @Render('application')
  getApplicationPage(@Req() req: Request) {
    return { title: 'Application', pageType: 'application', user: req.user };
  }

  // 05.1: Trainer temporarily disabled.
  // @Get('/mytrainer')
  // @Render('mytrainer')
  // getMytrainerPage(@Req() req: Request) {
  //   return { title: 'Mytrainer', pageType: 'mytrainer', user: req.user };
  // }

  // @Get('/admintrainer')
  // @Render('admintrainer')
  // getAdmintrainerPage(@Req() req: Request) {
  //   return { title: 'Admintrainer', pageType: 'admintrainer', user: req.user };
  // }

  @RequirePermission('APPLICATION_READ')
  @Get('/sections')
  @Render('sections')
  getSectionsPage(@Req() req: Request) {
    return { title: 'Sections', pageType: 'sections', user: req.user };
  }
}

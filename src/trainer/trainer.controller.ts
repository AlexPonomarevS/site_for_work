import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { TrainerService } from './trainer.service';
import { Question } from './question.model';

@Controller('trainer')
export class TrainerController {
  constructor(private readonly trainerService: TrainerService) {}

  @Get('questions')
  getQuestions() {
    return this.trainerService.getQuestions();
  }

  @Get('question/:id')
  getQuestion(@Param('id') id: string) {
    return this.trainerService.getQuestion(id);
  }

  @Post('question')
  createQuestion(@Body() question: Question) {
    return this.trainerService.createQuestion(question);
  }

  @Get('total')
  getTotalQuestions() {
    return this.trainerService.getTotalQuestions();
  }
}

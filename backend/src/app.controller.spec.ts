
import { Test, TestingModule } from '@nestjs/testing';
import { ServiceUnavailableException } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaService } from './prisma/prisma.service.js';

describe('AppController', () => {
  let appController: AppController;

  const prismaMock = {
    $queryRaw: vi.fn(),
  };

  beforeEach(async () => {
    prismaMock.$queryRaw.mockReset();

    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        AppService,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
      ],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return "Hello World!"', () => {
      expect(appController.getHello()).toBe('Hello World!');
    });
  });

  describe('health', () => {
    it('should return healthy when the database is connected', async () => {
      prismaMock.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);

      const result = await appController.checkHealth();

      expect(result.status).toBe('ok');
      expect(result.database).toBe('connected');
      expect(result.timestamp).toBeDefined();
      expect(prismaMock.$queryRaw).toHaveBeenCalledOnce();
    });

    it('should throw HTTP 503 when the database is unavailable', async () => {
      prismaMock.$queryRaw.mockRejectedValue(
        new Error('Database connection failed'),
      );

      await expect(appController.checkHealth()).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );

      await expect(appController.checkHealth()).rejects.toMatchObject({
        status: 503,
      });
    });
  });
});

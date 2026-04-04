import { Request, Response, NextFunction } from 'express';

export class AppError extends Error {
  constructor(
    public message: string,
    public statusCode: number = 500,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const errorHandler = (
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void => {
  console.error(`[Error] ${err.message}`, err.stack);

  if (err.name === 'AppError') {
    const appErr = err as AppError;
    res.status(appErr.statusCode).json({ success: false, message: appErr.message });
    return;
  }

  if (err.name === 'ZodError') {
    res.status(400).json({ success: false, message: 'Validation error', errors: err });
    return;
  }

  res.status(500).json({ success: false, message: 'Internal server error' });
};

export const notFound = (_req: Request, res: Response): void => {
  res.status(404).json({ success: false, message: 'Route not found' });
};

import { BadRequestException, ValidationPipe, type ValidationError } from '@nestjs/common';

export interface ValidationIssue {
    field: string;
    messages: string[];
}

function flatten(errors: ValidationError[], parent = ''): ValidationIssue[] {
    return errors.flatMap((error) => {
        const field = parent ? `${parent}.${error.property}` : error.property;
        const own = error.constraints ? [{ field, messages: Object.values(error.constraints) }] : [];
        return [...own, ...flatten(error.children ?? [], field)];
    });
}

/**
 * Global pipe. `whitelist` strips unknown properties (mass-assignment protection)
 * and `forbidNonWhitelisted` rejects them. Routes with dynamic query keys
 * (the catalog filters) override this explicitly.
 */
export function createValidationPipe(): ValidationPipe {
    return new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        exceptionFactory: (errors) =>
            new BadRequestException({
                code: 'VALIDATION_ERROR',
                message: 'Validation failed',
                details: flatten(errors),
            }),
    });
}
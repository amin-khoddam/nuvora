import type { Prisma } from '../../generated/prisma/client.js';
import { localize, localizeNullable } from '../locale.js';
import type { CategoryFilterDto } from '../dto/response.dto.js';
import { scaleCurrencyRange, type CurrencyRate } from '../services/currency.util.js';
import type { Locale } from '../shop.constants.js';

export type FilterRow = Prisma.FilterDefinitionGetPayload<{ include: { options: true; presets: true } }>;

/**
 * Maps a stored filter to its public shape. Money ranges are converted to the
 * requested currency. Returns null for a malformed range (the DB check
 * constraint should make this impossible).
 */
export function toFilterDto(definition: FilterRow, locale: Locale, rate: CurrencyRate): CategoryFilterDto | null {
  const label = localize(locale, definition.labelEn, definition.labelFa);

  if (definition.type === 'SELECT' || definition.type === 'MULTISELECT') {
    return {
      key: definition.key,
      label,
      type: definition.type === 'SELECT' ? 'select' : 'multiselect',
      options: definition.options.map((option) => ({
        value: option.value,
        label: localize(locale, option.labelEn, option.labelFa),
      })),
    };
  }

  const { valueType, minValue, maxValue, stepValue } = definition;
  if (valueType === null || minValue === null || maxValue === null || stepValue === null) return null;

  const bounds = {
    min: minValue.toNumber(),
    max: maxValue.toNumber(),
    step: stepValue.toNumber(),
    presets: definition.presets.map((preset) => ({ from: preset.fromValue.toNumber(), to: preset.toValue.toNumber() })),
  };
  const isCurrency = valueType === 'CURRENCY';

  return {
    key: definition.key,
    label,
    type: 'range',
    valueType: isCurrency ? 'currency' : 'number',
    unit: isCurrency ? null : localizeNullable(locale, definition.unitEn, definition.unitFa),
    ...(isCurrency ? scaleCurrencyRange(bounds, rate) : bounds),
  };
}
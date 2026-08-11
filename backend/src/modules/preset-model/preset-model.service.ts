import { prisma } from '../../lib/prisma';
import type { PresetModelSummary } from './preset-model.types';

const listPresetModels = async (): Promise<PresetModelSummary[]> => {
  const presets = await prisma.presetModel.findMany({ orderBy: { sortOrder: 'asc' } });
  return presets.map((p) => ({ id: p.id, label: p.label, imageUrl: p.imageUrl }));
};

export const presetModelService = { listPresetModels };

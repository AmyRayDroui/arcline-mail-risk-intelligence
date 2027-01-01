import type { Analysis } from '@mri/shared';

export interface Expected {
  levels: string[]; mustTag: string[]; mustNotTag: string[]; entityKeys: string[];
  relationships: [string, string, string][]; forbiddenRelationships?: [string, string, string][];
}

/** Returns a list of problems; empty means the analysis meets the expectations. */
export const compareToGolden = ({ assessment: a }: Analysis, want: Expected): string[] => {
  const has = ([f, t, to]: [string, string, string]) => a.relationships.some((r) => r.fromKey === f && r.type === t && r.toKey === to);
  return [
    ...(want.levels.includes(a.level) ? [] : [`level is ${a.level}, expected ${want.levels.join(' or ')}`]),
    ...want.mustTag.filter((t) => !a.tags.includes(t as never)).map((t) => `missing tag ${t}`),
    ...want.mustNotTag.filter((t) => a.tags.includes(t as never)).map((t) => `unexpected tag ${t}`),
    ...want.entityKeys.filter((k) => !a.entities.some((e) => e.key === k)).map((k) => `missing entity ${k}`),
    ...want.relationships.filter((r) => !has(r)).map((r) => `missing relationship ${r.join(' ')}`),
    ...(want.forbiddenRelationships ?? []).filter(has).map((r) => `forbidden relationship ${r.join(' ')}`),
  ];
};

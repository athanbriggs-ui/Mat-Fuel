import raw from './plan.json';
import type { Plan } from '../types';
export const plan = raw as unknown as Plan;
export const dayById = (id: string) => plan.days.find(d => d.id === id);

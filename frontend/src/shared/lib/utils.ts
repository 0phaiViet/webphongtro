import { useEffect, useState } from 'react';
import type { Invoice } from '../types/models';

export const money = (value: number) => new Intl.NumberFormat('vi-VN').format(value) + ' đ';
export const shortPrice = (value: number) =>
  new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(value / 1000000);
export const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
export const invoiceTotal = (
  invoice: Pick<
    Invoice,
    | 'rent'
    | 'service'
    | 'electricityPrevious'
    | 'electricityCurrent'
    | 'electricityRate'
    | 'waterPrevious'
    | 'waterCurrent'
    | 'waterRate'
  >,
) =>
  invoice.rent +
  (invoice.electricityCurrent - invoice.electricityPrevious) * invoice.electricityRate +
  (invoice.waterCurrent - invoice.waterPrevious) * invoice.waterRate +
  invoice.service;
export const monthLabel = (value: string) => {
  const [year, month] = value.split('-');
  return `Tháng ${Number(month)}/${year}`;
};

export function useStoredState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key);
      return saved ? (JSON.parse(saved) as T) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* Browser storage may be unavailable. */
    }
  }, [key, value]);
  return [value, setValue] as const;
}

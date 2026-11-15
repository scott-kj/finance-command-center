/** Independently invented examples for public financial regression tests. */
export const BASELINE_PROPERTIES = [
  { id: 'prop-example-901', unitNumber: '9001', roomNumber: '901', purchasePrice: 900_000, marketValue: 1_250_000, outstandingLoan: 650_000, monthlyRent: 9_000, monthlyMortgage: 5_500 },
  { id: 'prop-example-902', unitNumber: '9002', roomNumber: '902', purchasePrice: 1_450_000, marketValue: 1_750_000, outstandingLoan: 1_100_000, monthlyRent: 10_500, monthlyMortgage: 8_000 },
  { id: 'prop-example-903', unitNumber: '9003', roomNumber: '903', purchasePrice: 2_400_000, marketValue: 3_000_000, outstandingLoan: 1_800_000, monthlyRent: 15_000, monthlyMortgage: 12_000 },
] as const;

/** Invented monthly cash flow in THB; unrelated to any user's records. */
export const BASELINE_CASHFLOW = {
  grossInflow: 114_500, // 80,000 earned + 34,500 rent
  grossOutflow: 53_500, // 28,000 living + 25,500 mortgage
  grossRent: 34_500,
  mortgage: 25_500,
  dca: 7_500,
} as const;

import {describe,it,expect} from 'vitest';
import {createEmptyWorkspace,validateWorkspace,buildPortfolioSnapshot} from '@finance/core';
import {applyRecordEdit,prepareEditorRow,reconcileLinkedHoldings} from './recordEditor';
describe('web record editing',()=>{
 it('preserves unknown profile fields as null when editing the name',()=>{
  const empty=createEmptyWorkspace();const updated=applyRecordEdit(empty,'profile',{...empty.userSettings,name:'Test'},false);
  expect(updated.userSettings.currentAge).toBeNull();expect(updated.userSettings.targetNetWorth).toBeNull();
 });
 it('preserves nullable rental breakdowns and canonical metadata',()=>{
  const source=validateWorkspace({...createEmptyWorkspace(),rentalFees:[{id:'r',unitNumber:'101',propertyId:'p',period:'2026-01',amount:500,status:'Paid',rentAmount:null,utilitiesAmount:null}]});
  const updated=applyRecordEdit(source,'rentalFees',{...source.rentalFees[0],amount:'600'},false);
  expect(updated.rentalFees[0]).toMatchObject({amount:600,rentAmount:null,utilitiesAmount:null,propertyId:'p'});
 });
 it('preserves valuation date and handles sub-one-percent rate inputs',()=>{
  const source=validateWorkspace({...createEmptyWorkspace(),assets:[{id:'a',name:'Cash',type:'Asset',category:'Cash',currentValue:1000,interestRate:.03,lastUpdated:'2026-01-01'}]});
  const form=prepareEditorRow('assets',source.assets[0]);expect(form.interestRate).toBe(3);
  const updated=applyRecordEdit(source,'assets',{...form,name:'Savings',interestRate:'0.5'},false);
  expect(updated.assets[0].lastUpdated).toBe('2026-01-01');expect(updated.assets[0].interestRate).toBe(.005);
  expect(buildPortfolioSnapshot(updated).rows.assets[0].interestRate).toBe(.005);
 });
 it('allows an imported policy with unknown dates to be edited',()=>{
  const source=validateWorkspace({...createEmptyWorkspace(),insurancePolicies:[{id:'p',policyName:'Cover',provider:'Example',type:'Health',coverage:100,annualPremium:10,status:'Active',startDate:null,maturityDate:''}]});
  const updated=applyRecordEdit(source,'insurancePolicies',{...source.insurancePolicies[0],coverage:'200'},false);
  expect(updated.insurancePolicies[0].coverage).toBe(200);expect(updated.insurancePolicies[0].startDate).toBeNull();
 });
 it('relinks a rental record when its unit changes',()=>{
  const source=validateWorkspace({...createEmptyWorkspace(),properties:[{id:'p',name:'New',unitNumber:'202',status:'Rented',marketValue:100}],rentalFees:[{id:'r',propertyId:'old',unitNumber:'101',period:'2026-01',amount:50,status:'Paid'}]});
  expect(applyRecordEdit(source,'rentalFees',{...source.rentalFees[0],unitNumber:'202'},false).rentalFees[0].propertyId).toBe('p');
 });
 it('uses edited property values and rent once while retaining the separate debt row',()=>{
  const source=validateWorkspace({...createEmptyWorkspace(),properties:[{id:'property-101',name:'Condo 101',unitNumber:'101',status:'Rented',marketValue:1000,monthlyRent:100,outstandingLoan:400}],assets:[{id:'asset-101',name:'Condo 101',type:'Asset',category:'Real Estate',currentValue:1000},{id:'debt-101',name:'Mortgage 101',type:'Liability',category:'Real Estate',currentValue:400}]});
  const updated=applyRecordEdit(source,'properties',{...source.properties[0],marketValue:'1200',monthlyRent:'120'},false);
  const result=buildPortfolioSnapshot(updated);
  expect(result.balanceSheet.totalAssets).toBe(1200);expect(result.balanceSheet.netWorth).toBe(800);
  expect(result.cashflow.grossInflow).toBe(120);expect(updated.assets).toEqual(source.assets);
 });
 it('previews matching holding and cash values without adding holdings twice or changing unrelated assets',()=>{
  const source=validateWorkspace({...createEmptyWorkspace(),assets:[{id:'stock',name:'ABC investment',type:'Asset',category:'Investment',currentValue:500,purchaseValue:400,lastUpdated:'2026-01-01',notes:'Keep me'},{id:'cash',name:'Broker wallet',type:'Asset',category:'Cash',currentValue:100,purchaseValue:100},{id:'other',name:'Other savings',type:'Asset',category:'Cash',currentValue:900}],holdings:[{id:'h',section:'Stock',symbol:'ABC',currency:'USD',units:2,priceCcy:10,avgCostCcy:8,exchangeRateThb:30},{id:'c',section:'Cash',symbol:'Wallet',currency:'USD',units:4,priceCcy:1,avgCostCcy:1,exchangeRateThb:30},{id:'u',section:'Stock',symbol:'UNLINKED',currency:'THB',units:5,priceCcy:10,avgCostCcy:8,exchangeRateThb:1}]});
  const edited=applyRecordEdit(source,'holdings',{...source.holdings[0],priceCcy:'12'},false);
  expect(buildPortfolioSnapshot(edited).balanceSheet.netWorth).toBe(1500);
  const preview=reconcileLinkedHoldings(edited);
  expect(preview.changes).toEqual([{assetId:'stock',assetName:'ABC investment',before:500,after:720,purchaseBefore:400,purchaseAfter:480},{assetId:'cash',assetName:'Broker wallet',before:100,after:120,purchaseBefore:100,purchaseAfter:120}]);
  expect(preview.unlinkedHoldings).toEqual(['UNLINKED']);expect(preview.data.assets).toHaveLength(3);
  expect(preview.data.assets[0]).toMatchObject({lastUpdated:'2026-01-01',notes:'Keep me'});
  expect(preview.data.assets[2]).toEqual(source.assets[2]);expect(source.assets[0].currentValue).toBe(500);
  expect(buildPortfolioSnapshot(preview.data).balanceSheet.netWorth).toBe(1740);
  expect(reconcileLinkedHoldings(preview.data).changes).toEqual([]);
 });
 it('shows a cost-only reconciliation change in the preview',()=>{
  const source=validateWorkspace({...createEmptyWorkspace(),assets:[{id:'a',name:'ABC',type:'Asset',category:'Investment',currentValue:100,purchaseValue:0}],holdings:[{id:'h',section:'Fund',symbol:'ABC',currency:'THB',units:10,priceCcy:10,avgCostCcy:8,exchangeRateThb:1}]});
  expect(reconcileLinkedHoldings(source).changes[0]).toMatchObject({before:100,after:100,purchaseBefore:0,purchaseAfter:80});
 });
});

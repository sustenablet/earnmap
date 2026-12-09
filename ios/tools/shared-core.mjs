// Build the native JavaScriptCore resource from the web ledger's pure functions.
// The selected ranges deliberately exclude rendering, storage and authentication.
import fs from 'node:fs';
const source = fs.readFileSync('app.js','utf8');
function range(start,end) {
  const a=source.indexOf(start), b=source.indexOf(end,a);
  if(a<0 || b<=a) throw Error('Web ledger boundary changed: '+start);
  return source.slice(a,b);
}
const sections=[
 range('const billPresets','let accountReturn'),
 'let data=base(), reportPeriod="week";',
 range('const ac=id','function flash'),
 range('const hours=n','const titles='),
 range('const billPaid','function billRows'),
 range('function homeBreakdownData','const homeBreakdownMeta'),
 range('function cashFlow','const totals='),
 range('const shortDate=','function reportCompare'),
 range('const isFlexSource','function flexDepositOptions'),
 range('const paycheckId','function paycheckCard'),
 range('function paycheckBillOptions','function paycheckBills'),
 fs.readFileSync('import-merge.js','utf8')
];
fs.writeFileSync('ios/EarnMap/SharedCore.js',sections.join('\n'));

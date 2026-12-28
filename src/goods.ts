export const goods=['Wheat','Wood','Iron','Silk','Spices','Gems']
export const money=(n:number)=>'£'+n.toLocaleString('en-GB',{minimumFractionDigits:Number.isInteger(n)?0:2,maximumFractionDigits:2})
export const opening={day:0,prices:[20,40,80,100,60,150]}

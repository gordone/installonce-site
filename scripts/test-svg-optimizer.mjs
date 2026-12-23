import {test} from 'node:test';
import assert from 'node:assert/strict';
import {optimize} from 'svgo';

test('patched selector dependency retains SVG adapter style matching',()=>{
 const input='<svg xmlns="http://www.w3.org/2000/svg"><style>g > rect.mark:nth-child(2){fill:#f00}</style><g><rect width="1" height="1"/><rect class="mark" width="2" height="2"/></g></svg>';
 const result=optimize(input,{plugins:[{name:'inlineStyles',params:{onlyMatchedOnce:false}},'convertStyleToAttrs']});
 assert.match(result.data,/fill="#f00"/);
 assert.doesNotMatch(result.data,/<style>/);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pair, psi, profile, omitted, samples, margins, type State } from '../src/double-well.ts';
import { spectrum } from '../src/finite-well.ts';

// Independent 80-digit full transfer from the left exterior through both
// wells. The isolated energy separates the even and odd search intervals.
const anchors = [
  [2,0,-1.4696874658908625,-0.2035507418206557,1.266136724070207],
  [2,1,-1.044860871444898,-0.725098013092505,0.319762858352393],
  [2,2,-0.945206234877459,-0.864563609610412,0.080642625267048],
  [4,6,-2.415593043044113,-2.415589627847187,0.000003415196926456],
  [0.5,1,-0.167705108139238],
  [0.5,2,-0.139532520955294,-0.016694065281886,0.122838455673408],
  [0.5,1.2841862318686612,-0.1578145054036949,-6.267093214222175e-14,0.15781450540363223],
];
const near = (a: number,b: number,tol=1e-9) => assert.ok(Math.abs(a-b)<tol, `${a} vs ${b}`);

test('parity brackets, weak binding and narrowest split', () => {
  for (const [D,g,e,o,split] of anchors) {
    const r = pair(D,g), [even,odd] = r.states;
    assert.equal(r.states.length,o === undefined ? 1 : 2);
    near(even.energy,e);
    if (odd) {
      near(odd.energy,o); near(odd.energy/o,1,1e-8);
      near(r.splitting!,split); near(r.splitting!/split,1,1e-6);
    } else assert.equal(r.splitting,null);
    console.log('doubleAnchor',JSON.stringify([D,g,even.energy,odd?.energy,r.splitting,
      even.energy-e,odd && odd.energy-o,odd && r.splitting!/split-1]));
  }
  // Equality convention follows the computed 2/(q tan q).
  const critical = 2/Math.tan(1);
  for (const [g,status] of [[critical-1e-6,'single'],[critical,'edge'],[critical+1e-6,'pair'],
    [critical-1e-15,'unresolved'],[critical+1e-15,'unresolved']] as const) {
    const r=pair(0.5,g);
    assert.equal(r.status,status); assert.equal(r.states.length,status==='pair'?2:1);
    assert.equal(r.splitting===null,status!=='pair');
  }
  for (const x of [-1,7,NaN,Infinity]) {
    assert.throws(()=>pair(x,1)); assert.throws(()=>pair(2,x));
  }
  assert.throws(()=>pair(0.499,1)); assert.throws(()=>pair(4.001,1));
});

test('touching wells and approach to isolated energy from opposite sides', () => {
  for (const d of [0.5,1,Math.PI**2/8,2,3,4]) {
    const r=pair(d,0), single=spectrum(d,2);
    assert.equal(r.states.length,single.levels.length);
    r.states.forEach((s,i)=>{
      near(s.energy,single.levels[i].energy);
      near(s.tailMass,single.levels[i].outside);
      assert.equal(s.gapMass,0);
    });
  }
  const isolated=spectrum(2,1).levels[0].energy;
  near(isolated,-0.9075063317206565);
  let prev = [-2,0];
  for (let g=0;g<=6;g++) {
    const [e,o]=pair(2,g).states.map(s=>s.energy);
    assert.ok(prev[0]<e && e<isolated && isolated<o && o<prev[1]);
    prev=[e,o];
  }
  prev.forEach(e=>near(e,isolated,2e-4));
});

function integrate(f:(x:number)=>number,a:number,b:number) {
  const N=1024, dx=(b-a)/N;
  let sum=f(a)+f(b);
  for(let j=1;j<N;j++) sum+=(j%2 ? 4 : 2)*f(a+j*dx);
  return dx*sum/3;
}
function product(a:State,b:State) {
  const f=(x:number)=>psi(a,x)*psi(b,x);
  const h=a.h, w=h+1;
  const gap=integrate(f,-h,0)+integrate(f,0,h);
  const tails=(f(-w)+f(w))/(a.decay+b.decay);
  return {gap,tails,total:gap+tails+integrate(f,-w,-h)+integrate(f,h,w)};
}

test('full-line quadrature, sign, nodes and four interfaces',()=>{
  const worst:Record<string,number[]>={};
  for (const [D,g] of [...anchors,[4,0],[0.5,0],[2,6],[0.5,6]]) {
    const r=pair(D,g);
    r.states.forEach((s,n)=>{
      function check(key:string, value:number) {
        const v=Math.abs(value);
        near(v,0);
        if(!worst[key] || v>worst[key][0]) worst[key]=[v,D,g,n];
      }
      const {decay:u, k, h, center:A, inner:a, slope:b, edge:c}=s;
      assert.ok(-D<s.energy && s.energy<0 && u>0 && A>0);
      assert.equal(s.parity,n?'odd':'even');
      check('dispersion',s.energy+D-k*k/2);
      const {total,gap,tails}=product(s,s);
      check('norm',total-1);check('gap',gap-s.gapMass);check('tail',tails-s.tailMass);
      if(n) check('overlap',product(s,r.states[0]).total);
      const flip={...s,center:-A,inner:-a,slope:-b,edge:-c};
      check('sign',product(flip,flip).total-total);
      let last=0,nodes=0;
      for(let i=-1024;i<=1024;i++) {
        const x=(h+2)*i/1024,y=psi(s,x);
        check('reflection',psi(s,-x)-(n?-y:y));
        if(y*last<0) nodes++;
        if(y) last=y;
      }
      assert.equal(nodes,n);assert.ok(n ? psi(s,0)===0 && psi(s,0.01)>0 : psi(s,0)>0);
      for (const side of [-1,1]) {
        const sign=n?side:1;
        const x=side*h;
        check('innerValue',sign*a-A*(n?Math.sinh(u*x)/u:Math.cosh(u*x)));
        check('innerSlope',side*sign*b-A*(n?Math.cosh(u*x):u*Math.sinh(u*x)));
        check('outerValue',sign*(a*Math.cos(k)+b*Math.sin(k)/k-c));
        check('outerSlope',side*sign*(b*Math.cos(k)-a*k*Math.sin(k)+u*c));
        check('decay',psi(s,side*(h+1+1/u))/(sign*c)-1/Math.E);
      }
    });
  }
  console.log('doubleWorst',JSON.stringify(worst));
});

test('finite views preserve applied results and report both missing tails',()=>{
  for(const g of [0,1,6]) {
    const r=pair(2,g), saved=structuredClone(r);
    for(const s of r.states) for(const m of margins) for(const n of samples) {
      const points=profile(s,m,n);
      assert.equal(points.length,(g?6:4)*n+1);
      near(points[0].value**2/s.decay,omitted(s,m));
      assert.ok(points.some(p=>p.x===s.h) && points.some(p=>p.x===s.h+1));
    }
    assert.deepEqual(r,saved);
    assert.throws(()=>profile(r.states[0],3,1000000));
  }
});

// Separate Dirichlet Hamiltonian on [−L,L], h=1/m. Centered differences,
// jumps at nodes with half-cell weight. The common h in the inner product
// cancels for eigenvalues. No analytic count or reference energy enters.
function grid(D:number,g:number,L:number,m:number) {
  assert.ok(Number.isInteger(L) && L<=16 && L>g/2+1 && [32,64,128].includes(m));
  const inner=g*m/2,outer=inner+m;
  assert.ok(Number.isInteger(inner));
  const diag=Array.from({length:2*L*m-1},(_,i)=>{
    const j=Math.abs(i+1-L*m);
    const weight=j===outer || (inner && j===inner) ? 0.5 : j<outer && (!inner || j>inner) ? 1 : 0;
    return m*m-D*weight;
  });
  function count(E:number) {
    let v=Infinity,below=0;
    for(const d of diag) {
      v=d-E-m**4/(4*v);
      if(Math.abs(v)<1e-24) v=-1e-24;
      if(v<0) below++;
    }
    return below;
  }
  return Array.from({length:count(0)},(_,n)=>{
    let a=-D,b=0;
    for(let j=0;j<55;j++){
      const c=(a+b)/2;
      if(count(c)>n) b=c;
      else a=c;
    }
    return (a+b)/2;
  });
}
test('domain and grid refinement, missing diffuse state',()=>{
  const expected=[...anchors[1].slice(2)];
  const compare=(L:number,m:number)=>{
    const e=grid(2,1,L,m);
    assert.equal(e.length,2);
    const values=[...e,e[1]-e[0]], errors=values.map((x,i)=>Math.abs(x-expected[i]));
    console.log('doubleGrid',JSON.stringify({L,m,values,errors}));
    return errors;
  };
  const domains=[3,5,16].map(L=>compare(L,128));
  const spacings=[32,64,128].map(m=>compare(16,m));
  for(let n=0;n<3;n++){
    assert.ok(domains[2][n]<1e-3 && domains[2][n]<domains[0][n]);
    assert.ok(spacings[2][n]<spacings[1][n] && spacings[1][n]<spacings[0][n]);
  }
  const single=grid(0.5,1,16,128),short=grid(0.5,2,4,128),large=grid(0.5,2,16,128);
  console.log('doubleBox',JSON.stringify({single,short,large}));
  assert.equal(single.length,1);near(single[0],anchors[4][2],1e-3);
  assert.equal(short.length,1);assert.equal(large.length,2);assert.equal(pair(0.5,2).states.length,2);
});

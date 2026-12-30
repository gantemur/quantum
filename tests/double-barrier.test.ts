import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solve, field, scatter, resonances, scan } from '../src/double-barrier.ts';
import { match } from '../src/scattering.ts';
import { bind, calculate, initialResonance, validateResonance } from '../src/resonance-session.ts';

function close(actual:number,expected:number,tolerance=1e-9) {
  assert.ok(Math.abs(actual-expected) < tolerance,`${actual} vs ${expected}`);
}

// Simultaneous eight-unknown matching at 80 decimal digits. Unit left incidence,
// r and t at the outer faces, both gap amplitudes at x=1, then T and arg(t).
const references = [
  [2,2,1,-0.037825508889858285,-0.9915944479332595,-0.12364237347514903,0.004716480317931558,0.25938203936062293,0.07319488728462595,-0.08239090148424064,-0.22480789913822274,0.015309681705157672,3.103464991644227],
  [2,2,2,-0.10893762435162037,-0.170181188969074,0.8248499699409543,-0.5280089809937938,0.829818811030926,1.1089376243516205,-0.2791188133206944,0.9387564353825464,0.9591709569216976,-0.5694034924629043],
  [2,2,3,0.7907786504092889,-0.08345047252615583,0.06363833803815931,0.603038395646385,0.10835298057954873,0.689603136971248,0.02813551611474943,-0.3446681055189028,0.367705144692025,1.4656559759170347],
  [4,4,0.05,-0.9746555628569066,-0.22371053488838147,0.00008077532172107018,-0.00035191957632338644,0.004053068829860919,-0.0128357258748717,-0.001078858980517691,-0.013412267404648574,1.303720407987742e-7,-1.3451764725768351],
  [4,0,0.05,-0.9749974770617033,-0.22221010799306842,0.0003574500639159847,-0.0015683935966787842,0.059967678243231,-0.00009401931535409449,-0.05844744295017995,-0.013320662786757411,0.0000025876290222965543,-1.346715364505406],
  [0.01,3,0.05,0.020646134094221873,-0.001109724971305759,0.05366082234017027,0.998345141623491,0.9602313300187572,0.28018118860945496,0.019514140739550236,0.02433923281337684,0.9995725056574515,1.517098228363478],
  [0,4,4,2.0237693202019835e-82,-6.295502725429051e-83,-0.3033409376140143,-0.9528820890159762,-0.9513631281258474,0.308071742363045,-2.1221359837886164e-82,1.1367766305315686e-83,1,-1.878993173061619],
  [4,4,4,0.7624675789977267,-0.6124140312745516,0.13074593864935868,0.1627812790283212,0.13391577118394837,0.33592157128473077,-0.10361664981832498,-0.2764924599898208,0.043592245275398026,0.8941071513236878],
  [2,2,0.5217251616395421,2.2075225806812117e-15,-1.1274404416493355e-15,0.45483951122787075,0.8905734214684332,2.880343737983099,-1.4710680853155544,8.01696549352583e-15,3.0757797971526544,1,1.0986043293166594],
  [2,2,0.5061389723949713,0.20513728367768538,-0.676696900277621,0.6766969002776214,0.20513728367768552,0.7824090067995608,-2.1924224624940942,1.6441067428485998,1.4885540386863725,0.5000000000000003,0.29433961472370024],
  [2,2,0.5388072091592775,-0.6680946196633775,-0.2316237880202448,-0.23162378802024464,0.668094619663377,2.155904363332581,0.6232044818575714,-1.5846970884503415,1.4230399108601406,0.49999999999999967,1.9045220915460421],
  [4,4,0.2216167664091032,6.278579202567295e-16,-1.2102504930927055e-15,0.8876584125210981,0.460502489331517,7.845162508477066,-15.122229867538268,2.3227333570497908e-14,17.006716642288147,1,0.4785611995714016],
  [4,4,0.22137435538996184,-0.21375881845719302,-0.6740231209177916,0.6740231209178252,-0.21375881845720368,-3.6239977249180786,-11.495897442213042,8.523162143521336,8.493805071187856,0.500000000000025,-0.30710527683270294],
  [4,4,0.22185989534235825,-0.6741378731190613,0.21339664483426743,0.21339664483426146,0.6741378731190424,11.471454771470256,-3.6530790389508603,-8.512896931446969,8.483504398140585,0.49999999999998607,1.2642283353692383],
];
test('four-interface references including the narrow peak, its flanks and tiny transmission',()=>{
  for (const [H,g,E,...ref] of references) {
    const x = solve(H,g,E);
    [x.r,x.t,x.forward,x.backward].forEach((a,i)=>{
      close(a.re,ref[2*i]); close(a.im,ref[2*i+1]);
    });
    close(x.T/ref[8],1);
    const d = x.phaseT!-ref[9];
    close(Math.atan2(Math.sin(d),Math.cos(d)),0);
  }
});

test('free phase, joined width-two barrier and continuous linear threshold limit',()=>{
  for (const E of [.05,.5,1,2,4]) {
    for (const g of [0,.7,4]) {
      const x = solve(0,g,E);
      close(x.T,1); assert.equal(x.phaseR,null);
      close(x.t.re,Math.cos(x.k*(2+g))); close(x.t.im,Math.sin(x.k*(2+g)));
    }
    for (const H of [.001,.05,1,2,4]) {
      const x = solve(H,0,E), y = match({kind:'barrier',strength:H,width:2},E);
      for (const key of ['r','t'] as const) {
        close(x[key].re,y[key].re); close(x[key].im,y[key].im);
      }
    }
  }
  const exact = solve(2,2,2);
  for(const E of [2-1e-12,2+1e-12]) close(solve(2,2,E).T,exact.T);
  for (const x of [-1,4.001,NaN,Infinity]) {
    assert.throws(()=>solve(x,1,1)); assert.throws(()=>solve(1,x,1)); assert.throws(()=>solve(1,1,x));
  }
  assert.throws(()=>solve(1,1,.049)); assert.throws(()=>scan(1,1,.05,4,10000));
});

test('signed spatial currents, both joins of each slab and right-incidence reciprocity',()=>{
  for (const H of [0,.0001,.05,.3,1,2,4]) for (const g of [0,.1,1,2,4]) {
    const peaks = resonances(H,g).peaks;
    for (const E of [.05,.5,1,2,3,4,...peaks.map(p=>p.center)]) {
      const a = solve(H,g,E), {k} = a;
      assert.ok(a.incoming>0 && a.reflected<=0 && a.transmitted>0);
      for (const error of [a.residual,a.currentError,a.jumpPsi,a.jumpSlope]) close(error,0);
      const edges = [-2,0,1,1+g,2+g,4+g];
      for (let i=0;i<5;i++) for(let n=0;n<=20;n++) {
        const x = n===20 ? edges[i+1] : edges[i]+(edges[i+1]-edges[i])*n/20;
        close(field(a,i,x).current,k*a.T);
      }
      // Independent right incidence. Propagate a unit left-going outgoing wave
      // to the right face, then divide by its incoming coefficient there.
      let u=1,v=0,w=0,y=-k;
      for(const [p,d] of [[2*(E-H),1],[2*E,g],[2*(E-H),1]]) {
        const q = Math.sqrt(Math.abs(p)), C = p<0 ? Math.cosh(q*d) : Math.cos(q*d);
        const S = q ? (p<0? Math.sinh(q*d):Math.sin(q*d))/q : d;
        [u,v,w,y] = [C*u+S*w,C*v+S*y,C*w-p*S*u,C*y-p*S*v];
      }
      const re=(u-y/k)/2, im=(v+w/k)/2, norm=re*re+im*im;
      close(re/norm,a.t.re); close(-im/norm,a.t.im);
      close((u*re+v*im)/norm-1,a.r.re); close((v*re-u*im)/norm,a.r.im);
    }
  }
});

test('bracketed peaks and half heights are independent of the drawing mesh',()=>{
  for (const [H,E,lo,hi,width,phase] of [
    [2,.5217251616395421,.5061389723949713,.5388072091592775,.0326682367643062,1.098604329316662],
    [4,.2216167664091032,.2213743553899618,.2218598953423582,.0004855399523964,.478561199571403],
  ]) {
    const run = calculate(H,H,1,{revision:null,hash:null}), p = run.peaks[0];
    close(p.center,E,1e-12); close(p.lower!,lo,1e-12); close(p.upper!,hi,1e-12); close(p.width!/width,1,1e-9);
    for(const e of [p.lower!,p.upper!]) close(scatter(H,H,e).T,.5);
    const a = solve(H,H,p.center);
    close(a.T,1); close(a.phaseT!,phase); assert.equal(a.phaseR,null);
    assert.equal(bind(run,E,201).view.status,'coarse');
    assert.equal(bind(run,E,201,0,.25).view.status,'truncated');
    for(const n of [101,201,401]) assert.equal(bind(run,E,n,0,2).view.status,'resolved');
  }
  const missed = scan(4,4,.05,4,201).filter(x=>x.E<.4);
  assert.ok(Math.max(...missed.map(x=>x.T))<.01);
  const second = resonances(2,2).peaks[1];
  close(second.center,1.957463976633409); assert.equal(second.width,null);
  assert.equal(resonances(.15,4).peaks[0].width,null);
  for (const [H,g] of [[0,4],[4,0],[.01,1]]) assert.deepEqual(resonances(H,g).peaks,[]);
  assert.ok(resonances(2,(Math.PI/2-Math.atan(1))/2).uncertain);
});

test('check all detached fields, refinements and identity of comparison pins',()=>{
  const s = initialResonance();
  s.panels[0].pinned = structuredClone(s.active);
  validateResonance(s);
  for (const mutate of [
    (b:any)=>b.run.peaks[0].upper+=.001, (b:any)=>b.run.uncertain=true,
    (b:any)=>b.view.lo=.1, (b:any)=>b.selected.phaseT+=2*Math.PI,
    (b:any)=>b.selected.backward.im=0, (b:any)=>b.run.source.hash='c'.repeat(64),
  ]) {
    const invalid = structuredClone(s); mutate(invalid.panels[0].pinned);
    assert.throws(()=>validateResonance(invalid));
  }
});

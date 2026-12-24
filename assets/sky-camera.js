// One J2000 sphere. The two memory groups are opposite sides of the sky.
(() => {
  const {sin,cos,hypot,acos,PI}=Math;
  const rad=PI/180;
  // Preserve the first atlas and its original shortcut order for friends.
  const regions=[
    ['Ori','Cyg','Lyr','UMa','Cas','And','Per','Gem'],
    ['Phe','Pav','Car','Vel','Cen','Sco','Gru','Col']
  ];
  const normalize=a=>{
    const length=hypot(...a);
    return a.map(v=>v/length);
  };
  // Express every J2000 direction in the same reference frame, looking
  // towards RA 60°, Dec +75°. North is up before the viewport roll.
  function vector(ra,dec){
    const a=(ra-60)*rad,d=dec*rad,b=75*rad;
    return [-sin(a)*cos(d),sin(b)*cos(d)*cos(a)-cos(b)*sin(d),cos(b)*cos(d)*cos(a)+sin(b)*sin(d)];
  }
  function matrix([w,x,y,z]){
    return [
      1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),
      2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),
      2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)
    ];
  }
  function rotate(m,[x,y,z]){
    return [m[0]*x+m[1]*y+m[2]*z,m[3]*x+m[4]*y+m[5]*z,m[6]*x+m[7]*y+m[8]*z];
  }
  function compose([w,x,y,z],[a,b,c,d]){
    return normalize([w*a-x*b-y*c-z*d,w*b+x*a+y*d-z*c,w*c-x*d+y*a+z*b,w*d+x*c-y*b+z*a]);
  }
  // Shortest rotation that carries one unit ray to another.
  function arc([x,y,z],[a,b,c]){
    const w=1+x*a+y*b+z*c;
    if(w<1e-10)return normalize(Math.abs(x)<.8?[0,0,z,-y]:[0,-z,0,x]);
    return normalize([w,y*c-z*b,z*a-x*c,x*b-y*a]);
  }
  function project(m,p){
    const [x,y,z]=rotate(m,p);
    if(1+z<.001)return null;
    return [x/(1+z),y/(1+z)];
  }
  function ray(u,v){
    const r2=u*u+v*v,d=1+r2;
    return [2*u/d,2*v/d,(1-r2)/d];
  }
  const forward=[0,0,1];
  function bounds(q,directions){
    const m=matrix(q);
    let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
    for(const p of directions){
      const [x,y]=project(m,p);
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
    }
    return {x:(l+r)/2,y:(t+b)/2,w:r-l,h:b-t};
  }
  // Aim just off the south celestial pole to give Carina and Vela more
  // space. Fit the roll to the available rectangle only on entry or resize.
  function familyView({w,h},directions){
    const aim=arc(vector(320,-65),forward);
    const m=matrix(aim);
    const flat=directions.map(p=>project(m,p));
    let best=0,angle=0;
    for(let i=-30;i<30;i++){
      const a=i*3*rad,c=cos(a),s=sin(a);
      let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
      for(const [u,v] of flat){
        const px=c*u-s*v,py=s*u+c*v;
        if(px<left)left=px;
        if(px>right)right=px;
        if(py<top)top=py;
        if(py>bottom)bottom=py;
      }
      const scale=Math.min(w/(right-left),h/(bottom-top));
      if(scale>best){best=scale;angle=a}
    }
    return compose([cos(angle/2),0,0,sin(angle/2)],aim);
  }
  function layout(rect,directions,index=0){
    const {w,h,x,y}=rect,aspect=w/h;
    const angle=(aspect<.88?-32:aspect<1.2?80:aspect<1.57?69:54)*rad/2;
    const q=index===1?familyView(rect,directions):[cos(angle),0,0,sin(angle)];
    const box=bounds(q,directions);
    const unit=Math.min(w/box.w,h/box.h);
    return {rect,unit,cx:x-box.x*unit,cy:y-box.y*unit,home:{q,z:1}};
  }
  // Start looking along the boundary between the two halves. A quarter
  // turn puts the original north-facing Z axis on the left (screen X = -Z).
  // Keep V0's angular scale, but centre the optical axis on the observer.
  function sphere(rect,north){
    const roll=-104*rad/2,half=Math.SQRT1_2;
    const q=compose([half,0,-half,0],[cos(roll),0,0,sin(roll)]);
    const {unit}=layout(rect,north);
    return {rect,unit,cx:rect.x,cy:rect.y,home:{q,z:1}};
  }
  // Rotate the gaze locally. Use a fixed axis for a horizontal sweep
  // so repeated sweeps can go all the way around without tilting the sky.
  function turn(camera,yaw,pitch){
    const a=yaw/2,b=pitch/2;
    const q=compose([cos(b),sin(b),0,0],compose([cos(a),0,-sin(a),0],camera.q));
    return {q,z:camera.z};
  }
  // Keep the original shortcut framing for both skies.
  function locate(view,directions){
    const {rect,unit,home,cx,cy}=view;
    const mean=normalize([0,1,2].map(i=>directions.reduce((v,p)=>v+p[i],0)));
    let q=compose(arc(rotate(matrix(home.q),mean),forward),home.q);
    let z=1;
    for(let i=0;i<4;i++){
      const b=bounds(q,directions);
      z=Math.min(42,.83*Math.min(rect.w/b.w,rect.h/b.h)/unit);
      const center=ray((rect.x-cx)/(unit*z),(rect.y-cy)/(unit*z));
      q=compose(arc(ray(b.x,b.y),center),q);
    }
    return {q,z};
  }
  // Keep the ray under the mouse/fingers fixed even during combined pan/zoom.
  function move(view,camera,z,x,y,dx=0,dy=0){
    const u=x-view.cx,v=y-view.cy,s=camera.z*view.unit,t=z*view.unit;
    return {q:compose(arc(ray(u/s,v/s),ray((u+dx)/t,(v+dy)/t)),camera.q),z};
  }
  function interpolate(a,b,f,fly=false){
    const dot=a.q.reduce((s,v,i)=>s+v*b.q[i],0);
    const theta=acos(Math.min(1,Math.abs(dot)));
    const u=theta<.0001?1-f:sin((1-f)*theta)/sin(theta);
    const v=(dot<0?-1:1)*(theta<.0001?f:sin(f*theta)/sin(theta));
    const q=normalize(a.q.map((x,i)=>x*u+b.q[i]*v));
    // Pull back between distant targets so the route is visible.
    const distance=fly?sin(PI*f)**2*Math.min(.96,theta*1.15):0;
    const z=Math.exp(((1-f)*Math.log(a.z)+f*Math.log(b.z))*(1-distance));
    return {q,z};
  }
  // Hit-test the same projected segments we paint, in CSS pixels. An edge
  // can cross the viewport even when neither endpoint is on screen.
  function hitGroup(groups,p,radius){
    let best=null,limit=radius*radius;
    for(const group of groups){
      function check(x,y){
        const d=(x-p.x)**2+(y-p.y)**2;
        if(d<limit||(!best&&d===limit)){limit=d;best=group}
      }
      for(const n of group.nodes)if(n.visible)check(n.x,n.y);
      for(const [a,b] of group.segments||group.lines){
        const dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy;
        if(!Number.isFinite(len))continue;
        const t=len?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/len)):0;
        check(a.x+t*dx,a.y+t*dy);
      }
    }
    return best;
  }
  window.SkyCamera={regions,vector,matrix,project,layout,sphere,turn,locate,move,interpolate,hitGroup};
})();

// Reference for a reviewed, synchronous, non-privileged local probe.
// Register the descriptor in extension/engine/services.js only after its app
// exists and has service-probe. New authority requires separate review.
export const exampleProbe=Object.freeze({
  id:'example-probe',app:'example',title:'Example local probe',
  permissions:Object.freeze([]),origins:Object.freeze([]),
  start(){
    let active=true;
    return {
      probe(){return active?{ok:true,message:'Local service responded.'}:{ok:false,message:'Unavailable.'};},
      dispose(){active=false;}
    };
  }
});

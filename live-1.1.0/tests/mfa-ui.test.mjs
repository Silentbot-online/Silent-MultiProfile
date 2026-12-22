import {readFile} from 'node:fs/promises';
import {createContext,runInContext} from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import {newSecret,newRecoveryCodes} from '../src/services/totp.mjs';

const src=await readFile(new URL('../src/pages/account-security.js',import.meta.url),'utf8');
const entry=await readFile(new URL('../src/frontend/app.js',import.meta.url),'utf8');
const workspace=await readFile(new URL('../src/components/workspace.js',import.meta.url),'utf8');
const settings=await readFile(new URL('../src/pages/settings.js',import.meta.url),'utf8');
const script=entry.replace('/* dashboard code */',()=>[workspace,settings,src].join('\n'));
function mount(mode,start='overview',next=''){
  const post=[],redirect=[],message={},events={},fields={},btn={disabled:false};
  const field=name=>fields[name]={value:'',focus(){this.focused=true;}};
  const form={
    elements:{namedItem:key=>fields[key]},
    querySelector:q=>q==='[type=submit]'?btn:q==='[name=code]'?fields.code:null,
    addEventListener(type,fn){events[type]=fn;}
  };
  btn.insertAdjacentHTML=(position,markup)=>{assert.equal(position,'beforebegin');form.markup=markup;field('code');};
  const root={querySelector:q=>q==='#auth-form'?form:q==='#message'?message:null};
  const context=createContext({
    document:{getElementById:()=>root,cookie:''},URLSearchParams,
    window:{addEventListener:(type,fn)=>{events[type]=fn;}},
    history:{replaceState(...args){redirect.push(args[2]);}},
    location:{pathname:mode==='reset'?'/reset-password':'/login',search:next?'?next='+encodeURIComponent(next):'',hash:'',replace:p=>redirect.push(p)},
    FormData:class{[Symbol.iterator](){return Object.entries(fields).map(([k,v])=>[k,v.value])[Symbol.iterator]();}},
    fetch:async(path,opt)=>{
      if(path==='/api/account/preferences'&&opt.method==='GET')return Response.json({revision:1,settings:{start}});
      const body=JSON.parse(opt.body);post.push({path,body});
      if(!body.code)return Response.json({requiresSecondFactor:true});
      if(body.code==='invalid')return Response.json({error:'Try again'},{status:403});
      return Response.json({ok:true});
    }
  });
  runInContext(script,context);
  field('password').value='a synthetic passphrase';
  if(mode==='reset'){field('token').value='a'.repeat(64);field('confirmation').value=fields.password.value;}
  else field('email').value='qa@example.test';
  return {form,btn,fields,root,events,post,redirect,message,submit:()=>events.submit({currentTarget:form,preventDefault(){}})};
}

for(const mode of ['login','reset']){
  test('MFA '+mode+' waits for a second factor, permits retry and clears codes',async()=>{
    const {form,btn,fields,root,post,redirect,submit,message}=mount(mode);
    assert.doesNotMatch(root.innerHTML,/name="code"/);
    await submit();
    assert.equal(redirect.length,0);
    assert.equal(btn.disabled,false);
    assert.equal(fields.code.focused,true);
    assert.match(form.markup,mode==='reset'?/Backup code/:/Authenticator or backup code/);
    fields.code.value='invalid';
    await submit();
    assert.equal(fields.code.value,'');
    assert.equal(redirect.length,0);
    assert.match(message.innerHTML,/Try again/);
    fields.code.value=mode==='reset'?newRecoveryCodes()[0]:'012345';
    await submit();
    assert.equal(post[2].path,'/api/'+mode);
    assert.equal(post[2].body.password,post[0].body.password);
    assert.equal(post[2].body.code.length,mode==='reset'?39:6);
    if(mode==='reset')assert.equal(post[2].body.token,post[0].body.token);
    assert.deepEqual(redirect,[mode==='reset'?'/login':'/dashboard']);
    assert.equal(fields.password.value,'');
    assert.equal(fields.code.value,'');
  });
}
test('post-MFA navigation honors explicit portal links and rejects external targets',async()=>{
  for(const [start,next,want] of [['profiles','','/dashboard/profiles'],['profiles','/dashboard/settings','/dashboard/settings'],['https://example.org/','//example.org','/dashboard']]){
    const {fields,submit,redirect}=mount('login',start,next);
    await submit();assert.equal(redirect.length,0);
    fields.code.value='012345';
    await submit();
    assert.deepEqual(redirect,[want]);
  }
});
test('MFA setup validates enrollment information before displaying it',()=>{
  const context=createContext({me:{mfa:true,recoveryRemaining:7,email:'me@example.test'},esc:v=>v});
  runInContext(src,context);
  const result={secret:newSecret(),codes:newRecoveryCodes()};
  const panel=context.mfaEnrollment(result);
  for(const code of result.codes)assert.ok(panel.includes(code));
  assert.ok(panel.includes(result.secret));
  assert.doesNotMatch(panel,/https?:|href=|src=/);
  assert.throws(()=>context.mfaEnrollment({...result,codes:Array(8).fill(result.codes[0])}));
  assert.match(context.mfaSettings(),/7 unused backup codes/);
  assert.match(context.mfaPasswordField(),/pattern="\[0-9\]\{6\}"/);
  assert.match(context.mfaActionForm('enable'),/name="saved" type="checkbox" required/);
  context.me.mfa=false;
  assert.equal(context.mfaPasswordField(),'');
  assert.match(context.mfaSettings(),/Set up authenticator/);
});

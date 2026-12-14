const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {initializeApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const {getAuth}=require('firebase-admin/auth');
initializeApp();const db=getFirestore(),auth=getAuth();
exports.managePos=onCall({region:'asia-southeast1'},async req=>{
 if(!req.auth)throw new HttpsError('unauthenticated','Login required');
 const p=(await db.doc('users/'+req.auth.uid).get()).data();
 if(p?.role!=='admin'||p.active!==true)throw new HttpsError('permission-denied','Admin only');
 const d=req.data||{};const validCode=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,40}$/.test(s);
 if(d.action==='store'){
  if(!validCode(d.code)||typeof d.name!=='string'||!d.name.trim()||d.name.length>150||typeof d.address!=='string'||d.address.length>300)throw new HttpsError('invalid-argument','Invalid store');
  const ref=db.doc('stores/'+d.code);const batch=db.batch();batch.create(ref,{code:d.code,name:d.name.trim(),address:d.address,active:true});if(d.code!=='2636PVC')batch.create(ref.collection('store').doc('config'),{payload:JSON.stringify({products:[],toppings:[],bankConfig:{bank:'',account:'',owner:''},qrImage:''})});await batch.commit();return {ok:true};
 }
 if(d.action==='user'){
  if(!validCode(d.storeId)||!['manager','staff'].includes(d.role)||typeof d.email!=='string'||typeof d.password!=='string'||d.password.length<8)throw new HttpsError('invalid-argument','Invalid account');
  if((await db.doc('stores/'+d.storeId).get()).data()?.active!==true)throw new HttpsError('failed-precondition','Store inactive');
  const u=await auth.createUser({email:d.email,password:d.password,disabled:true});
  try{await db.doc('users/'+u.uid).create({email:d.email,role:d.role,storeId:d.storeId,active:true});await auth.updateUser(u.uid,{disabled:false});}catch(e){await db.doc('users/'+u.uid).delete().catch(()=>{});await auth.deleteUser(u.uid).catch(()=>{});throw e;}return {ok:true};
 }
 if(d.action==='deleteStore'){
  if(!validCode(d.code))throw new HttpsError('invalid-argument','Invalid store');
  await db.doc('stores/'+d.code).update({active:false,deleted:true,deletedAt:new Date()});return {ok:true};
 }
 if(d.action==='editStore'){
  if(!validCode(d.code)||typeof d.name!=='string'||!d.name.trim()||d.name.length>150||typeof d.address!=='string'||d.address.length>300||typeof d.active!=='boolean')throw new HttpsError('invalid-argument','Invalid store');
  const ref=db.doc('stores/'+d.code);await db.runTransaction(async tx=>{const snap=await tx.get(ref);if(snap.data()?.deleted===true)throw new HttpsError('failed-precondition','Store deleted');tx.update(ref,{name:d.name.trim(),address:d.address,active:d.active});});return {ok:true};
 }
 if(d.action==='editUser'){
  if(typeof d.uid!=='string'||!d.uid||d.uid.includes('/')||!validCode(d.storeId)||!['manager','staff'].includes(d.role)||typeof d.password!=='string'||(d.password&&d.password.length<8))throw new HttpsError('invalid-argument','Invalid account');
  const ref=db.doc('users/'+d.uid),u=(await ref.get()).data();if(!u||!['manager','staff'].includes(u.role))throw new HttpsError('permission-denied','Cannot change admin');
  if((await db.doc('stores/'+d.storeId).get()).data()?.active!==true)throw new HttpsError('failed-precondition','Store inactive');
  if(d.password){await auth.updateUser(d.uid,{password:d.password});await auth.revokeRefreshTokens(d.uid);}
  await ref.update({role:d.role,storeId:d.storeId});return {ok:true};
 }
 if(d.action==='deleteUser'){
  if(typeof d.uid!=='string'||!d.uid||d.uid.includes('/')||d.uid===req.auth.uid)throw new HttpsError('invalid-argument','Invalid account');
  const ref=db.doc('users/'+d.uid),u=(await ref.get()).data();if(!u||!['manager','staff'].includes(u.role))throw new HttpsError('permission-denied','Cannot delete admin');
  await ref.update({active:false});try{await auth.deleteUser(d.uid);}catch(e){if(e.code!=='auth/user-not-found')throw e;}await ref.delete();return {ok:true};
 }
 if(d.action==='toggle'){
  if(typeof d.uid!=='string'||!d.uid||d.uid.includes('/')||typeof d.active!=='boolean')throw new HttpsError('invalid-argument','Invalid account');
  const ref=db.doc('users/'+d.uid),u=(await ref.get()).data();if(!u||!['manager','staff'].includes(u.role))throw new HttpsError('permission-denied','Cannot change admin');
  if(!d.active){await ref.update({active:false});await auth.updateUser(d.uid,{disabled:true});await auth.revokeRefreshTokens(d.uid);}else{await auth.updateUser(d.uid,{disabled:false});await ref.update({active:true});}return {ok:true};
 }
 throw new HttpsError('invalid-argument','Unknown action');
});

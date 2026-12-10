const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {initializeApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const {getAuth}=require('firebase-admin/auth');
initializeApp();
const db=getFirestore();
exports.leaveSso=onCall({region:'asia-southeast2'},async req=>{
  const a=req.auth;
  if(!a||a.token.attendanceTenant!=='global-aviation-attendance'||a.token.attendanceRole!=='user')
    throw new HttpsError('permission-denied','Hanya karyawan Absensi.');
  const live=await getAuth().getUser(a.uid);
  if(live.disabled||live.customClaims?.attendanceRole!=='user'||live.customClaims?.attendanceTenant!=='global-aviation-attendance'||String(live.customClaims?.attendanceId)!==String(a.token.attendanceId))
    throw new HttpsError('permission-denied','Akun Absensi tidak aktif.');
  const base=db.collection('global_leave').doc('data');
  const map=await base.collection('ssoLinks').doc(a.uid).get();
  // Shared accounts have identical UIDs; never infer a match by name or email.
  const uid=map.exists?map.data()?.leaveUid:a.uid;
  if((map.exists&&map.data()?.active!==true)||typeof uid!=='string'||!uid||uid.includes('/'))
    throw new HttpsError('failed-precondition','Akun Cuti belum dihubungkan. Hubungi HRD.');
  const [staff,admin,head,superuser]=await Promise.all(['users','admins','heads','superadmins'].map(c=>base.collection(c).doc(uid).get()));
  if(!staff.exists)throw new HttpsError('failed-precondition','Akun Cuti belum dihubungkan. Hubungi HRD.');
  if(admin.exists||head.exists||superuser.exists)
    throw new HttpsError('permission-denied','Akun tujuan bukan akun karyawan biasa.');
  const target=await getAuth().getUser(uid);
  if(target.disabled||['admin','news_admin'].includes(target.customClaims?.attendanceRole))
    throw new HttpsError('permission-denied','Akun tujuan tidak diizinkan.');
  return {token:await getAuth().createCustomToken(uid,{leaveSso:true})};
});

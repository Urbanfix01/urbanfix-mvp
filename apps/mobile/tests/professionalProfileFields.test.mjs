import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadMobile } from './helpers/loadMobile.mjs';
const fields = await loadMobile('src/services/professionalProfile.ts');

test('professional trades support serialized arrays and historical plain lists', () => {
  const expected = ['Plomería', 'Electricidad', 'Aire acondicionado'];
  assert.deepEqual(fields.professionalSpecialties(' ["Plomería"," Electricidad ","Aire acondicionado","Plomería",null,""] '), expected);
  assert.deepEqual(fields.professionalSpecialties('Plomería, Electricidad; Aire acondicionado'), expected);
  assert.deepEqual(fields.professionalSpecialties(expected), expected);
  assert.deepEqual(fields.professionalSpecialties('[]'), []);
});

test('professional contacts reject missing identities and malformed phone numbers', () => {
  assert.equal(fields.professionalIdentityError('Persona QA', 'Taller QA', '+54 9 387 123-4567'), '');
  for (const values of [[' ', 'Taller', '123456789'], ['Persona', '', '123456789'], ['Persona', 'Taller', 'hola123456789'], ['Persona', 'Taller', '123'], ['Persona', 'Taller', '+1234567890123456']]) assert.ok(fields.professionalIdentityError(...values));
});
test('social links require the actual network host and reject lookalikes, credentials and foreign schemes', () => {
  assert.equal(fields.professionalSocialUrl('www.instagram.com/persona', ['instagram.com'], 'Instagram'), 'https://www.instagram.com/persona');
  for (const value of ['https://instagram.com.evil.invalid/persona', 'https://fakeinstagram.com/persona', 'https://user:secret@instagram.com/persona', 'javascript:alert(1)', 'https://instagram.com:8443/persona']) assert.throws(() => fields.professionalSocialUrl(value, ['instagram.com'], 'Instagram'));
  assert.equal(fields.professionalSocialUrl('', ['instagram.com'], 'Instagram'), null);
});
test('unknown percentages remain empty and invalid percentages are rejected instead of silently changed', () => {
  assert.equal(fields.professionalPercent(''), null); assert.equal(fields.professionalPercent('10,5'), 10.5); assert.equal(fields.professionalPercent('0'), 0);
  for (const value of ['-10', '101', 'abc', '10.3.4', '10%']) assert.throws(() => fields.professionalPercent(value));
});
test('a private owner preview projects commercial fields without documents, bank data or precise coordinates', () => {
  const profile={id:'owner',full_name:'Persona',business_name:'Taller',phone:'123456789',specialties:'Plomería; Electricidad, Plomería',city:'Salta',company_address:'SECRET ADDRESS',service_lat:-24.7,service_lng:-65.4,bank_alias:'SECRET BANK',identity_document_number:'SECRET DOCUMENT',internal_notes:'SECRET INTERNAL',email:'SECRET EMAIL',working_hours:'{"label":"Lun a Vie 09:00 - 18:00"}',instagram_url:'https://www.instagram.com/persona',work_photo_urls:['https://assets.example.invalid/photo.jpg','https://assets.example.invalid/storage/v1/object/sign/urbanfix-private/doc.jpg?token=SECRET'],profile_published:false};
  const preview=fields.ownerProfessionalPreview(profile);
  assert.equal(preview.specialty,'Plomería · Electricidad');assert.equal(preview.address,'Salta');assert.equal(preview.lat,null);assert.equal(preview.lng,null);assert.equal(preview.working_hours_label,'Lun a Vie 09:00 - 18:00');
  assert.doesNotMatch(JSON.stringify(preview),/SECRET/);assert.equal(preview.work_photo_urls.length,1);assert.ok(!Object.hasOwn(preview,'profile_published'));
});
test('public profile images exclude signed files, private buckets and credentials',()=>{
  for(const value of ['https://example.invalid/storage/v1/object/sign/private/doc.png?token=x','https://example.invalid/urbanfix-private/doc.png','https://example.invalid/photo.png?access_token=x','https://user:secret@example.invalid/photo.png','file:///private.png','javascript:alert(1)'])assert.equal(fields.publicProfileImage(value),null);
  assert.equal(fields.publicProfileImage('https://example.invalid/photo.png'),'https://example.invalid/photo.png');
});

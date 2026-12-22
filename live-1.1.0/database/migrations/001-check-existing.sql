-- Read-only verification of existing MultiProfile tables. No migrations.
SELECT id,uuid,email,full_name,password_hash,role_id,status,two_factor_enabled,last_login_at,created_at FROM users LIMIT 0;
SELECT id,name FROM roles LIMIT 0;
SELECT user_id,role_id FROM user_roles LIMIT 0;
SELECT id,user_id,token_hash,payload,expires_at,created_at FROM sessions LIMIT 0;
SELECT id,user_id,email,token,type,is_used,expires_at FROM email_verifications LIMIT 0;
SELECT id,user_id,email,token,is_used,expires_at FROM password_resets LIMIT 0;
SELECT id,user_id,name,notes,startup_url,device_type,browser,browser_brand,os,is_archived,created_at,updated_at FROM profiles LIMIT 0;
SELECT id,user_id,event,action,created_at FROM audit_logs LIMIT 0;

IF (SELECT COUNT(*) FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id WHERE u.status='active' AND r.name='user' AND u.password_hash='replaced fixture marker')<>1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='User persistence'; END IF;
IF (SELECT COUNT(*) FROM profiles WHERE name='QA' AND is_archived=0)<>1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Profile restore and rollback'; END IF;
IF (SELECT COUNT(*) FROM email_verifications WHERE is_used=1)<>1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Verification persistence'; END IF;
IF (SELECT COUNT(*) FROM password_resets WHERE is_used=1)<>1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Reset persistence'; END IF;
IF (SELECT COUNT(*) FROM sessions)<>0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Session persistence'; END IF;
IF (SELECT COUNT(*) FROM audit_logs WHERE event='portal')<>3 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Audit persistence'; END IF;

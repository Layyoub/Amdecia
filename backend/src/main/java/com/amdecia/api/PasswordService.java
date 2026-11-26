package com.amdecia.api;

import org.springframework.stereotype.Service;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;

@Service
public class PasswordService {
    private static final int ITERATIONS=210_000;
    private final SecureRandom random=new SecureRandom();
    public String hash(String password){byte[] salt=new byte[16];random.nextBytes(salt);byte[] derived=derive(password,salt,ITERATIONS);return "pbkdf2$"+ITERATIONS+"$"+Base64.getEncoder().withoutPadding().encodeToString(salt)+"$"+Base64.getEncoder().withoutPadding().encodeToString(derived);}
    public boolean verify(String password,String encoded){try{String[] p=encoded.split("\\$");if(p.length!=4||!p[0].equals("pbkdf2"))return false;int iterations=Integer.parseInt(p[1]);byte[] salt=Base64.getDecoder().decode(p[2]),expected=Base64.getDecoder().decode(p[3]);return MessageDigest.isEqual(expected,derive(password,salt,iterations));}catch(RuntimeException ex){return false;}}
    private byte[] derive(String password,byte[] salt,int iterations){try{PBEKeySpec spec=new PBEKeySpec(password.toCharArray(),salt,iterations,256);try{return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();}finally{spec.clearPassword();}}catch(Exception ex){throw new IllegalStateException("Password hashing is unavailable",ex);}}
}

-- OPTIONAL, sirf purane data ke liye: pehle dashboard se walk-in booking 10 digit number se save hoti thi,
-- jabki website/WhatsApp 91XXXXXXXXXX se. Ek hi customer do baar dikhta tha. Ye sab 91 format mein kar deta hai.
insert into customers (phone, name)
  select '91' || phone, name from customers where length(phone) = 10
  on conflict (phone) do nothing;
update bookings set customer_phone = '91' || customer_phone where length(customer_phone) = 10;
delete from customers where length(phone) = 10;
